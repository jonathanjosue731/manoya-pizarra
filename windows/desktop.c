// ManoYa — pizarra local para Windows x64.
// El contenido se carga desde un recurso integrado. No se inicia ningún servidor.
#define WIN32_LEAN_AND_MEAN
#define UNICODE
#define _UNICODE
#define COBJMACROS
#undef _WIN32_WINNT
#define _WIN32_WINNT 0x0A00
#include <windows.h>
#include <objbase.h>
#include <shlobj.h>
#include <commdlg.h>
#include <wchar.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include "WebView2.h"

#define APP_TITLE L"ManoYa  •  Pizarra del proyecto"
#define APP_CLASS L"ManoYaBoard.Demo.1"
#define WM_EXPORT (WM_APP+1)
#define WM_FINISH (WM_APP+2)
#define WM_FAIL   (WM_APP+3)
#define MAX_DOC (64u * 1024u * 1024u)
static HWND window;
static ICoreWebView2 *browser;
static ICoreWebView2Controller *controller;
static WCHAR folder[512],profile[544],statefile[544],previous[544];
static BOOL ready,closing,hasError,navigated;
static HINSTANCE instance;
static const GUID settings3ID={0xfdb5ab74,0xaf33,0x4854,{0x84,0xf0,0x0a,0x63,0x1d,0xeb,0x5e,0xba}};
static const GUID controller4ID={0x97d418d5,0xa426,0x4e49,{0xa1,0x51,0xe1,0xa1,0x0f,0x32,0x7d,0x9e}};

static BOOL folders(void) {
    WCHAR local[MAX_PATH];
    if (FAILED(SHGetFolderPathW(NULL,CSIDL_LOCAL_APPDATA|CSIDL_FLAG_CREATE,NULL,SHGFP_TYPE_CURRENT,local))) return FALSE;
    swprintf(folder,512,L"%ls\\ManoYaPizarraDemo",local);
    if (!CreateDirectoryW(folder,NULL) && GetLastError()!=ERROR_ALREADY_EXISTS) return FALSE;
    swprintf(profile,544,L"%ls\\WebView2",folder);
    swprintf(statefile,544,L"%ls\\pizarra.json",folder);
    swprintf(previous,544,L"%ls\\anterior.json",folder);
    return TRUE;
}
static WCHAR *decode(const char *bytes,DWORD size,const WCHAR *pre){
    if(!bytes||!size||size>MAX_DOC)return NULL;
    if(size>=3 && !memcmp(bytes,"\xEF\xBB\xBF",3)){bytes+=3;size-=3;}
    int len=MultiByteToWideChar(CP_UTF8,MB_ERR_INVALID_CHARS,bytes,(int)size,NULL,0);
    if(len<=0)return NULL;
    size_t prefix=wcslen(pre);
    WCHAR *out=calloc(prefix+len+1,sizeof(WCHAR));
    if(!out)return NULL;
    memcpy(out,pre,prefix*sizeof(WCHAR));
    if(!MultiByteToWideChar(CP_UTF8,MB_ERR_INVALID_CHARS,bytes,(int)size,out+prefix,len)){free(out);return NULL;}
    return out;
}
static BOOL saveUtf8(const WCHAR *file,const WCHAR *text,BOOL bom){
    // Escribir y sincronizar antes de sustituir el archivo anterior.
    if(!file || !*file || wcslen(file)>MAX_PATH-18 || !text)return FALSE;
    int len=WideCharToMultiByte(CP_UTF8,0,text,-1,NULL,0,NULL,NULL);
    if(len<=1||(unsigned)len>MAX_DOC)return FALSE;
    char *bytes=malloc((size_t)len+3);
    if(!bytes)return FALSE;
    if(bom)memcpy(bytes,"\xEF\xBB\xBF",3);
    if(!WideCharToMultiByte(CP_UTF8,0,text,-1,bytes+(bom?3:0),len,NULL,NULL)){free(bytes);return FALSE;}
    WCHAR tmp[MAX_PATH];
    swprintf(tmp,MAX_PATH,L"%ls.%08lx.tmp",file,(unsigned long)GetCurrentProcessId());
    HANDLE h=CreateFileW(tmp,GENERIC_WRITE,0,NULL,CREATE_NEW,FILE_ATTRIBUTE_NORMAL,NULL);
    BOOL ok=FALSE;
    if(h!=INVALID_HANDLE_VALUE){
        DWORD wrote=0,needed=(DWORD)len-1+(bom?3:0);
        ok=WriteFile(h,bytes,needed,&wrote,NULL)&&wrote==needed&&FlushFileBuffers(h);
        CloseHandle(h);
        if(ok)ok=MoveFileExW(tmp,file,MOVEFILE_REPLACE_EXISTING|MOVEFILE_WRITE_THROUGH);
        if(!ok)DeleteFileW(tmp);
    }
    free(bytes);return ok;
}
static void send(const WCHAR*msg){if(browser)ICoreWebView2_PostWebMessageAsString(browser,msg);}
static void loadState(void){
    HANDLE h=CreateFileW(statefile,GENERIC_READ,FILE_SHARE_READ,NULL,OPEN_EXISTING,FILE_ATTRIBUTE_NORMAL,NULL);
    if(h==INVALID_HANDLE_VALUE){
        BOOL missing=GetLastError()==ERROR_FILE_NOT_FOUND;
        send(missing?L"load:":L"load:!");return;
    }
    LARGE_INTEGER len={0};WCHAR *reply=NULL;
    if(GetFileSizeEx(h,&len) && len.QuadPart>0 && len.QuadPart<MAX_DOC){
        char *bytes=malloc(len.LowPart);
        DWORD n=0;
        if(bytes&&ReadFile(h,bytes,len.LowPart,&n,NULL)&&n==len.LowPart)
            reply=decode(bytes,n,L"load:");
        free(bytes);
    }
    CloseHandle(h);
    if(reply){
        if(wcsncmp(reply+5,L"{\"format\":\"manoya-pizarra\"",26)==0)CopyFileW(statefile,previous,FALSE);
        send(reply);free(reply);
    }else send(L"load:!");
}
static BOOL copyToClipboard(const WCHAR *text){
    SIZE_T len=(wcslen(text)+1)*sizeof(WCHAR);
    HGLOBAL block=GlobalAlloc(GMEM_MOVEABLE,len);
    if(!block)return FALSE;
    WCHAR *dest=(WCHAR*)GlobalLock(block);
    if(!dest){GlobalFree(block);return FALSE;}
    memcpy(dest,text,len);GlobalUnlock(block);
    if(!OpenClipboard(window)){GlobalFree(block);return FALSE;}
    BOOL ok=EmptyClipboard()&&SetClipboardData(CF_UNICODETEXT,block)!=NULL;
    CloseClipboard();if(!ok)GlobalFree(block);return ok;
}
static void exportFile(WCHAR *body,BOOL isTxt){
    WCHAR filename[MAX_PATH];
    wcscpy(filename,isTxt?L"ManoYa_Proyecto.txt":L"ManoYa_Respaldo.json");
    OPENFILENAMEW of={0};of.lStructSize=sizeof(of);of.hwndOwner=window;
    of.lpstrTitle=isTxt?L"Exportar todo el proyecto":L"Guardar respaldo de la pizarra";
    of.lpstrFilter=isTxt?L"Documento de texto UTF-8 (*.txt)\0*.txt\0\0":L"Respaldo de ManoYa (*.json)\0*.json\0\0";
    of.nFilterIndex=1;of.lpstrFile=filename;of.nMaxFile=MAX_PATH;
    of.lpstrDefExt=isTxt?L"txt":L"json";
    of.Flags=OFN_EXPLORER|OFN_OVERWRITEPROMPT|OFN_PATHMUSTEXIST|OFN_NOCHANGEDIR;
    if(GetSaveFileNameW(&of)){
        if(!_wcsicmp(filename,statefile)||!_wcsicmp(filename,previous)||!saveUtf8(filename,body,isTxt))
            send(L"export-error");
        else send(isTxt?L"txt-saved":L"json-saved");
    }else if(CommDlgExtendedError())send(L"export-error");
    free(body);
}
static void received(WCHAR *msg){
    if(!wcscmp(msg,L"get")){
        if(!ready){ready=TRUE;loadState();}return;
    }
    if(!ready)return;
    if(!wcsncmp(msg,L"save:",5)){
        WCHAR *payload=wcschr(msg+5,L':');
        if(!payload||payload>msg+18||payload[1]!=L'{')return;
        *payload++=0;
        hasError=!saveUtf8(statefile,payload,FALSE);
        WCHAR ans[45];swprintf(ans,45,L"%ls:%ls",hasError?L"error":L"ok",msg+5);send(ans);
    }else if(!wcsncmp(msg,L"copy:",5)){
        send(copyToClipboard(msg+5)?L"copied":L"copy-error");
    }else if(!wcsncmp(msg,L"txt:",4)||!wcsncmp(msg,L"json:",5)){
        BOOL isTxt=msg[0]==L't';WCHAR *p=_wcsdup(msg+(isTxt?4:5));
        if(!p||!PostMessageW(window,WM_EXPORT,(WPARAM)isTxt,(LPARAM)p)){free(p);send(L"export-error");}
    }else if(closing&&!wcsncmp(msg,L"closed:",7)){
        PostMessageW(window,WM_FINISH,hasError||wcscmp(msg,L"closed:ok")!=0,0);
    }
}
// Los receptores COM son estáticos y viven durante toda la sesión.
#define HANDLER(T,NAME,G) \
 static HRESULT STDMETHODCALLTYPE NAME##QI(T *self,REFIID iid,void **obj){\
    static GUID ours={0};\
    if(!obj)return E_POINTER;\
    *obj=NULL;\
    if(!ours.Data1)CLSIDFromString(G,&ours);\
    if(IsEqualGUID(iid,&IID_IUnknown)||IsEqualGUID(iid,&ours)){*obj=self;return S_OK;}return E_NOINTERFACE;\
 }\
 static ULONG STDMETHODCALLTYPE NAME##Add(T *self){(void)self;return 2;}\
 static ULONG STDMETHODCALLTYPE NAME##Rel(T *self){(void)self;return 1;}\
 static T##Vtbl NAME##vt={NAME##QI,NAME##Add,NAME##Rel,NAME##Call};\
 static T NAME={&NAME##vt};

static HRESULT STDMETHODCALLTYPE messagesCall(ICoreWebView2WebMessageReceivedEventHandler*self,ICoreWebView2 *sender,ICoreWebView2WebMessageReceivedEventArgs*args){
    (void)self;
    LPWSTR message=NULL;
    if(sender && SUCCEEDED(ICoreWebView2WebMessageReceivedEventArgs_TryGetWebMessageAsString(args,&message))&&message){
        received(message);CoTaskMemFree(message);
    }
    return S_OK;
}
HANDLER(ICoreWebView2WebMessageReceivedEventHandler,messages,L"{57213f19-00e6-49fa-8e07-898ea01ecbd2}")
static HRESULT STDMETHODCALLTYPE navigationCall(ICoreWebView2NavigationStartingEventHandler*self,ICoreWebView2 *sender,ICoreWebView2NavigationStartingEventArgs*a){
    (void)self;(void)sender;
    // El documento local es la única navegación permitida.
    if(navigated)ICoreWebView2NavigationStartingEventArgs_put_Cancel(a,TRUE);
    navigated=TRUE;return S_OK;
}
HANDLER(ICoreWebView2NavigationStartingEventHandler,navigation,L"{9adbe429-f36d-432b-9ddc-f8881fbd76e3}")
static void resizeView(void){
    if(controller){RECT r;GetClientRect(window,&r);ICoreWebView2Controller_put_Bounds(controller,r);}
}
static void failed(void){PostMessageW(window,WM_FAIL,0,0);}
static HRESULT STDMETHODCALLTYPE initializedCall(ICoreWebView2CreateCoreWebView2ControllerCompletedHandler*self,HRESULT hr,ICoreWebView2Controller *ctrl){
    (void)self;
    if(FAILED(hr)||!ctrl){failed();return S_OK;}
    controller=ctrl;ICoreWebView2Controller_AddRef(ctrl);
    if(FAILED(ICoreWebView2Controller_get_CoreWebView2(ctrl,&browser))||!browser){failed();return S_OK;}
    ICoreWebView2Settings *settings=NULL;
    if(SUCCEEDED(ICoreWebView2_get_Settings(browser,&settings))&&settings){
        ICoreWebView2Settings_put_IsScriptEnabled(settings,TRUE);
        ICoreWebView2Settings_put_IsWebMessageEnabled(settings,TRUE);
        ICoreWebView2Settings_put_AreDevToolsEnabled(settings,FALSE);
        ICoreWebView2Settings_put_IsZoomControlEnabled(settings,FALSE);
        ICoreWebView2Settings_put_IsStatusBarEnabled(settings,FALSE);
        ICoreWebView2Settings3 *s3=NULL;
        if(SUCCEEDED(ICoreWebView2Settings_QueryInterface(settings,&settings3ID,(void**)&s3))&&s3){
            ICoreWebView2Settings3_put_AreBrowserAcceleratorKeysEnabled(s3,FALSE);
            ICoreWebView2Settings3_Release(s3);
        }
        ICoreWebView2Settings_Release(settings);
    }
    ICoreWebView2Controller4 *ctrl4=NULL;
    if(SUCCEEDED(ICoreWebView2Controller_QueryInterface(ctrl,&controller4ID,(void**)&ctrl4))&&ctrl4){
        ICoreWebView2Controller4_put_AllowExternalDrop(ctrl4,FALSE);
        ICoreWebView2Controller4_Release(ctrl4);
    }
    EventRegistrationToken navToken={0},msgToken={0};
    if(FAILED(ICoreWebView2_add_NavigationStarting(browser,&navigation,&navToken))||
       FAILED(ICoreWebView2_add_WebMessageReceived(browser,&messages,&msgToken))){failed();return S_OK;}
    resizeView();ICoreWebView2Controller_put_IsVisible(ctrl,TRUE);
    HRSRC id=FindResourceW(instance,MAKEINTRESOURCEW(101),RT_RCDATA);
    if(!id){failed();return S_OK;}
    HGLOBAL res=LoadResource(instance,id);
    WCHAR *html=res?decode((char*)LockResource(res),SizeofResource(instance,id),L""):NULL;
    if(!html||FAILED(ICoreWebView2_NavigateToString(browser,html)))failed();
    free(html);return S_OK;
}
HANDLER(ICoreWebView2CreateCoreWebView2ControllerCompletedHandler,initialized,L"{6c4819f3-c9b7-4260-8127-c9f5bde7f68c}")
static HRESULT STDMETHODCALLTYPE environmentCall(ICoreWebView2CreateCoreWebView2EnvironmentCompletedHandler*self,HRESULT hr,ICoreWebView2Environment *env){
    (void)self;
    if(FAILED(hr)||!env||FAILED(ICoreWebView2Environment_CreateCoreWebView2Controller(env,window,&initialized)))failed();
    return S_OK;
}
HANDLER(ICoreWebView2CreateCoreWebView2EnvironmentCompletedHandler,environment,L"{4e8a3389-c9d8-4bd2-b6b5-124fee6cc14d}")

static LRESULT CALLBACK handle(HWND hwnd,UINT message,WPARAM w,LPARAM l){
    switch(message){
        case WM_SIZE:
            if(controller){
                ICoreWebView2Controller_put_IsVisible(controller,w!=SIZE_MINIMIZED);
                if(w!=SIZE_MINIMIZED)resizeView();
            }
            return 0;
        case WM_MOVE:
            if(controller)ICoreWebView2Controller_NotifyParentWindowPositionChanged(controller);
            return 0;
        case WM_SETFOCUS:
            if(controller)ICoreWebView2Controller_MoveFocus(controller,COREWEBVIEW2_MOVE_FOCUS_REASON_PROGRAMMATIC);
            return 0;
        case WM_GETMINMAXINFO:{
            MINMAXINFO *mi=(MINMAXINFO*)l;mi->ptMinTrackSize.x=760;mi->ptMinTrackSize.y=560;return 0;
        }
        case WM_DPICHANGED:{
            RECT *r=(RECT*)l;SetWindowPos(hwnd,NULL,r->left,r->top,r->right-r->left,r->bottom-r->top,SWP_NOZORDER|SWP_NOACTIVATE);return 0;
        }
        case WM_EXPORT:exportFile((WCHAR*)l,(BOOL)w);return 0;
        case WM_FAIL:
            MessageBoxW(hwnd,L"No se pudo iniciar WebView2. Puedes abrir index.html con tu navegador para usar la pizarra sin instalar nada.",APP_TITLE,MB_ICONWARNING);
            DestroyWindow(hwnd);return 0;
        case WM_CLOSE:
            if(!ready){DestroyWindow(hwnd);return 0;}
            if(!closing){closing=TRUE;SetTimer(hwnd,1,4500,NULL);send(L"close");}
            return 0;
        case WM_TIMER:
            if(w==1&&closing)PostMessageW(hwnd,WM_FINISH,TRUE,0);
            return 0;
        case WM_FINISH:
            if(!closing)return 0;
            KillTimer(hwnd,1);closing=FALSE;
            if(w&&MessageBoxW(hwnd,L"No se pudo confirmar el guardado local. ¿Cerrar de todas formas? Puedes cancelar y guardar un respaldo JSON.",APP_TITLE,MB_YESNO|MB_DEFBUTTON2|MB_ICONWARNING)!=IDYES)return 0;
            DestroyWindow(hwnd);return 0;
        case WM_DESTROY:
            if(controller)ICoreWebView2Controller_Close(controller);
            if(browser){ICoreWebView2_Release(browser);browser=NULL;}
            if(controller){ICoreWebView2Controller_Release(controller);controller=NULL;}
            PostQuitMessage(0);return 0;
    }
    return DefWindowProcW(hwnd,message,w,l);
}
int WINAPI wWinMain(HINSTANCE h,HINSTANCE ignored,LPWSTR args,int cmd){
    (void)ignored;(void)args;(void)cmd;
    instance=h;
    HANDLE mutex=CreateMutexW(NULL,FALSE,L"Local\\ManoYaPizarraDemo-v1-window");
    if(mutex&&GetLastError()==ERROR_ALREADY_EXISTS){
        HWND prev=FindWindowW(APP_CLASS,NULL);
        if(prev){if(IsIconic(prev))ShowWindow(prev,SW_RESTORE);SetForegroundWindow(prev);}
        CloseHandle(mutex);return 0;
    }
    if(FAILED(CoInitializeEx(NULL,COINIT_APARTMENTTHREADED))||!folders()){
        MessageBoxW(NULL,L"No se pudo crear la carpeta local. Puedes usar index.html en su lugar.",APP_TITLE,MB_ICONWARNING);return 1;
    }
    WNDCLASSEXW w={0};w.cbSize=sizeof(w);w.lpfnWndProc=handle;w.hInstance=h;w.lpszClassName=APP_CLASS;
    w.hIcon=LoadIconW(NULL,IDI_APPLICATION);w.hIconSm=w.hIcon;
    w.hCursor=LoadCursorW(NULL,IDC_ARROW);w.hbrBackground=(HBRUSH)(COLOR_WINDOW+1);
    if(!RegisterClassExW(&w))return 1;
    window=CreateWindowExW(0,APP_CLASS,APP_TITLE,WS_OVERLAPPEDWINDOW|WS_CLIPCHILDREN,CW_USEDEFAULT,CW_USEDEFAULT,1320,820,NULL,NULL,h,NULL);
    if(!window)return 1;
    ShowWindow(window,SW_SHOWMAXIMIZED);UpdateWindow(window);
    if(FAILED(CreateCoreWebView2EnvironmentWithOptions(NULL,profile,NULL,&environment)))failed();
    MSG msg;
    while(GetMessageW(&msg,NULL,0,0)>0){TranslateMessage(&msg);DispatchMessageW(&msg);}
    CoUninitialize();if(mutex)CloseHandle(mutex);return 0;
}

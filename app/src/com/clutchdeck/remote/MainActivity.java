package com.clutchdeck.remote;

import android.app.Activity;
import android.content.*;
import android.content.pm.ActivityInfo;
import android.content.pm.PackageManager;
import android.os.*;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import android.view.*;
import android.webkit.*;
import java.io.*;
import java.security.KeyStore;
import java.nio.charset.StandardCharsets;
import java.util.*;
import javax.crypto.*;
import javax.crypto.spec.GCMParameterSpec;
import org.json.JSONObject;

public final class MainActivity extends Activity {
    private static final String BASE="https://appassets.androidplatform.net/";
    private static final String KEY="clutch.obs.v1";
    private WebView ui;
    private Transport network,desktop;
    private SharedPreferences prefs;
    private boolean stopped, immersiveDeck;
    private final Set<String> bundle=new HashSet<>(Arrays.asList("index.html","PlusJakartaSans.ttf","ui.css","icons.js","protocol.js","client.js","app.js","panels.js","deck.js","deck.css","pc.js","monitor.js","gestures.js","grid.css"));
    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        prefs=getSharedPreferences("clutch",MODE_PRIVATE);
        network=new Transport(this::deliver);desktop=new Transport(this::deliver);
        ui=new WebView(this);
        ui.setBackgroundColor(0xff000000);
        WebSettings s=ui.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        s.setCacheMode(WebSettings.LOAD_NO_CACHE);
        ui.setWebViewClient(new WebViewClient(){
            @Override public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest req){return true;}
            @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest req) {
                String url=req.getUrl().toString();
                if (url.startsWith(BASE) && bundle.contains(url.substring(BASE.length()))) {
                    String name=url.substring(BASE.length());
                    String mime=name.endsWith(".html")?"text/html":name.endsWith(".css")?"text/css":name.endsWith(".ttf")?"font/ttf":"application/javascript";
                    try { return new WebResourceResponse(mime,name.endsWith(".ttf")?null:"UTF-8",getAssets().open(name)); }
                    catch(IOException ignored){}
                }
                return new WebResourceResponse("text/plain","UTF-8",403,"Blocked",Collections.emptyMap(),new ByteArrayInputStream(new byte[0]));
            }
        });
        ui.addJavascriptInterface(new Device(),"Device");
        setContentView(ui);
        if (Build.VERSION.SDK_INT>=30) {
            getWindow().setDecorFitsSystemWindows(false);
            ui.setOnApplyWindowInsetsListener((v,in)->{
                android.graphics.Insets pad=in.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                ViewGroup.MarginLayoutParams lp=(ViewGroup.MarginLayoutParams)v.getLayoutParams();
                if(lp.leftMargin!=pad.left || lp.topMargin!=pad.top || lp.rightMargin!=pad.right || lp.bottomMargin!=pad.bottom){
                    lp.setMargins(pad.left,pad.top,pad.right,pad.bottom);v.setLayoutParams(lp);
                }
                return WindowInsets.CONSUMED;
            });
            ui.requestApplyInsets();
        }
        ui.loadUrl(BASE+"index.html");
    }
    private static String quote(String t) {
        return JSONObject.quote(t).replace("\u2028","\\u2028").replace("\u2029","\\u2029");
    }
    private void deliver(int id,String kind,String data) {
        String js="window.fromDevice&&window.fromDevice("+id+","+quote(kind)+","+quote(data)+")";
        runOnUiThread(()->{ if(ui!=null)ui.evaluateJavascript(js,null); });
    }
    private void scan(){
        if(checkSelfPermission(android.Manifest.permission.CAMERA)!=PackageManager.PERMISSION_GRANTED)
            requestPermissions(new String[]{android.Manifest.permission.CAMERA},21);
        else startActivityForResult(new Intent(this,ScanActivity.class),22);
    }
    @Override public void onRequestPermissionsResult(int code,String[] names,int[] values){
        super.onRequestPermissionsResult(code,names,values);
        if(code==21 && values.length>0 && values[0]==PackageManager.PERMISSION_GRANTED) scan();
        else deliver(0,"notice","Camera unavailable. Enter the OBS details manually.");
    }
    @Override protected void onActivityResult(int req,int result,Intent item){
        super.onActivityResult(req,result,item);
        if(req!=22 || item==null)return;
        if(result==RESULT_OK) deliver(0,"qr", item.getStringExtra("text"));
        else deliver(0,"notice","Camera unavailable. Enter the OBS details manually.");
    }
    // Only the deck can hide the system UI. Continue respecting camera cutouts
    // and keyboard insets, and let an edge swipe show Android navigation.
    @SuppressWarnings("deprecation")
    private void updateSystemBars(){
        if(ui==null)return;
        if(Build.VERSION.SDK_INT>=30){
            WindowInsetsController controller=getWindow().getInsetsController();
            if(controller==null)return;
            if(immersiveDeck){
                controller.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
                controller.hide(WindowInsets.Type.systemBars());
            } else {
                controller.show(WindowInsets.Type.systemBars());
                controller.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_BARS_BY_SWIPE);
            }
            ui.requestApplyInsets();
        }else{
            getWindow().getDecorView().setSystemUiVisibility(immersiveDeck?
                View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY|View.SYSTEM_UI_FLAG_FULLSCREEN|
                View.SYSTEM_UI_FLAG_HIDE_NAVIGATION:View.SYSTEM_UI_FLAG_VISIBLE);
        }
    }
    @Override public void onWindowFocusChanged(boolean hasFocus){
        super.onWindowFocusChanged(hasFocus);
        if(hasFocus&&immersiveDeck)updateSystemBars();
    }
    @Override public void onBackPressed(){
        ui.evaluateJavascript("window.handleBack?window.handleBack():false",r->{if(!"true".equals(r)) moveTaskToBack(true);});
    }
    @Override protected void onStop(){
        stopped=true;
        if(ui!=null)ui.evaluateJavascript("window.suspendDeck&&window.suspendDeck()",null);
        super.onStop();
    }
    @Override protected void onResume(){
        super.onResume();
        if (ui!=null && stopped)ui.evaluateJavascript("window.resumeDeck&&window.resumeDeck()",null);
        stopped=false;
    }
    @Override protected void onDestroy(){
        if(network!=null)network.destroy();if(desktop!=null)desktop.destroy();
        if(ui!=null){ui.removeJavascriptInterface("Device");ui.destroy();ui=null;}
        super.onDestroy();
    }
    private SecretKey key() throws Exception {
        KeyStore store=KeyStore.getInstance("AndroidKeyStore");store.load(null);
        if(store.containsAlias(KEY))return (SecretKey)store.getKey(KEY,null);
        KeyGenerator k=KeyGenerator.getInstance("AES","AndroidKeyStore");
        k.init(new KeyGenParameterSpec.Builder(KEY,KeyProperties.PURPOSE_ENCRYPT|KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).build());
        return k.generateKey();
    }
    public final class Device {
        @JavascriptInterface public void immersive(boolean on){
            runOnUiThread(()->{immersiveDeck=on;updateSystemBars();});
        }
        @JavascriptInterface public void paired(int id,String host,int port,String pin,String token){(id<0?desktop:network).open(id,host,port,pin,token,id<0);}
        @JavascriptInterface public void youtube(String video){
            if(video!=null && video.matches("[a-zA-Z0-9_-]{11}"))
                runOnUiThread(()->startActivity(new Intent(MainActivity.this,WatchActivity.class).putExtra("video",video)));
        }
        @JavascriptInterface public void open(int id,String host,int port){network.connect(id,host,port);}
        @JavascriptInterface public boolean send(int id,String data){return (id<0?desktop:network).send(id,data);}
        @JavascriptInterface public void close(int id){(id<0?desktop:network).close(id);}
        @JavascriptInterface public void camera(){runOnUiThread(MainActivity.this::scan);}
        @JavascriptInterface public void awake(boolean on){runOnUiThread(()->{if(ui!=null)ui.setKeepScreenOn(on);});}
        @JavascriptInterface public void buzz(boolean warn){
            runOnUiThread(()->{if(ui!=null)ui.performHapticFeedback(warn?HapticFeedbackConstants.LONG_PRESS:HapticFeedbackConstants.VIRTUAL_KEY);});
        }
        @JavascriptInterface public void orientation(String mode){
            int val=ActivityInfo.SCREEN_ORIENTATION_FULL_SENSOR;
            switch(mode){
                case "portrait": val=ActivityInfo.SCREEN_ORIENTATION_PORTRAIT;break;
                case "landscape": val=ActivityInfo.SCREEN_ORIENTATION_LANDSCAPE;break;
                case "left": val=ActivityInfo.SCREEN_ORIENTATION_REVERSE_LANDSCAPE;break;
                case "down": val=ActivityInfo.SCREEN_ORIENTATION_REVERSE_PORTRAIT;break;
            }
            final int o=val;runOnUiThread(()->setRequestedOrientation(o));
        }
        @JavascriptInterface public boolean remember(String endpoint,String password){
            try {
                Cipher c=Cipher.getInstance("AES/GCM/NoPadding");c.init(Cipher.ENCRYPT_MODE,key());
                c.updateAAD(endpoint.getBytes(StandardCharsets.UTF_8));
                String iv=Base64.encodeToString(c.getIV(),Base64.NO_WRAP);
                String data=Base64.encodeToString(c.doFinal(password.getBytes(StandardCharsets.UTF_8)),Base64.NO_WRAP);
                prefs.edit().putString("ip",endpoint).putString("iv",iv).putString("blob",data).apply();
                return true;
            }catch(Exception ex){return false;}
        }
        @JavascriptInterface public String recall(String endpoint){
            if(!endpoint.equals(prefs.getString("ip","")))return "";
            try{
                Cipher c=Cipher.getInstance("AES/GCM/NoPadding");
                c.init(Cipher.DECRYPT_MODE,key(),new GCMParameterSpec(128,Base64.decode(prefs.getString("iv",""),Base64.NO_WRAP)));
                c.updateAAD(endpoint.getBytes(StandardCharsets.UTF_8));
                return new String(c.doFinal(Base64.decode(prefs.getString("blob",""),Base64.NO_WRAP)),StandardCharsets.UTF_8);
            }catch(Exception ex){return "";}
        }
        @JavascriptInterface public void forget(){prefs.edit().clear().apply();}
    }
}

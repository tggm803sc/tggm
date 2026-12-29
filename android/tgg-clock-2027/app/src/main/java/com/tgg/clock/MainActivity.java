package com.tgg.clock;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.view.WindowManager;
import android.view.View;
import android.view.Gravity;
import android.widget.FrameLayout;
import android.widget.TextView;
import android.util.Log;
import java.io.InputStream;
import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import android.webkit.*;
import android.widget.Toast;

public class MainActivity extends Activity {
    private WebView web;private TextView loading;private boolean exactPreviously;
    @Override public void onCreate(Bundle state){
        super.onCreate(state);exactPreviously=AlarmEngine.permitted(this);
        FrameLayout root=new FrameLayout(this);root.setBackgroundColor(0xff10110f);
        web=new WebView(this);web.setBackgroundColor(0xff10110f);
        // The offline UI has no 3D content: software compositing also supports low-memory devices.
        web.setLayerType(View.LAYER_TYPE_SOFTWARE,null);
        root.addView(web,new FrameLayout.LayoutParams(-1,-1));
        loading=new TextView(this);loading.setText("TGG CLOCK\nOpening clock…");loading.setTextColor(0xffe7c773);loading.setTextSize(20);loading.setGravity(Gravity.CENTER);loading.setBackgroundColor(0xff10110f);
        root.addView(loading,new FrameLayout.LayoutParams(-1,-1));setContentView(root);
        WebSettings s=web.getSettings();s.setJavaScriptEnabled(true);s.setDomStorageEnabled(true);s.setAllowFileAccess(false);s.setAllowContentAccess(false);s.setBlockNetworkLoads(true);s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        web.addJavascriptInterface(new NativeBridge(),"TGGNative");
        web.setWebViewClient(new WebViewClient(){
            @Override public boolean shouldOverrideUrlLoading(WebView view,WebResourceRequest request){return true;}
            @Override public void onPageFinished(WebView view,String url){
                view.evaluateJavascript("(function(){var el=document.getElementById('main-time');return !!(el && el.textContent && el.textContent.indexOf('--:--:--')<0 && document.getElementById('view-clock'));})()",result->{
                    if("true".equals(result)){loading.setVisibility(View.GONE);Log.i("TGGClock","TGG_UI_READY");}
                    else {loading.setText("TGG CLOCK\nClock interface did not initialize. Reopen the app.");Log.e("TGGClock","TGG_UI_NOT_READY: "+result);}
                });
            }
            @Override public void onReceivedError(WebView view,WebResourceRequest request,WebResourceError error){
                if(request.isForMainFrame()){loading.setVisibility(View.VISIBLE);loading.setText("TGG CLOCK\nCould not open the offline interface.");Log.e("TGGClock","Local WebView load error: "+error.getDescription());}
            }
        });
        // Read only the packaged, trusted asset. An inline document avoids file:// loading restrictions.
        try(InputStream in=getAssets().open("clock.html");ByteArrayOutputStream out=new ByteArrayOutputStream()){
            byte[] buffer=new byte[4096];for(int n;(n=in.read(buffer))!=-1;)out.write(buffer,0,n);
            web.loadDataWithBaseURL("https://tgg-clock.invalid/",out.toString(StandardCharsets.UTF_8.name()),"text/html","UTF-8",null);
        }catch(Exception error){loading.setText("TGG CLOCK\nClock asset unavailable.");Log.e("TGGClock","Offline asset load failed",error);}
    }
    @Override protected void onResume(){super.onResume();boolean allowed=AlarmEngine.permitted(this);if(allowed&&!exactPreviously)AlarmEngine.reschedule(this);exactPreviously=allowed;if(web!=null)web.evaluateJavascript("if(window.tggRefreshNative)window.tggRefreshNative()",null);}
    private void permissions(){
        if(Build.VERSION.SDK_INT>=33&&checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)!=PackageManager.PERMISSION_GRANTED){requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS},7);return;}
        if(Build.VERSION.SDK_INT>=31&&!AlarmEngine.permitted(this)){
            try{startActivity(new Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM,Uri.parse("package:"+getPackageName())));}catch(Exception e){Toast.makeText(this,"Open Settings > Apps > Special app access > Alarms & reminders",Toast.LENGTH_LONG).show();}
        }else Toast.makeText(this,"Exact alarms are enabled.",Toast.LENGTH_SHORT).show();
    }
    @Override public void onRequestPermissionsResult(int code,String[] names,int[] result){super.onRequestPermissionsResult(code,names,result);if(code==7&&Build.VERSION.SDK_INT>=31&&!AlarmEngine.permitted(this)){try{startActivity(new Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM,Uri.parse("package:"+getPackageName())));}catch(Exception ignored){}}if(web!=null)web.evaluateJavascript("if(window.tggRefreshNative)window.tggRefreshNative()",null);}
    public final class NativeBridge {
        @JavascriptInterface public String getAlarms(){return AlarmEngine.alarms(MainActivity.this).toString();}
        @JavascriptInterface public String syncAlarms(String json){return AlarmEngine.sync(MainActivity.this,json);}
        @JavascriptInterface public boolean canSchedule(){return AlarmEngine.permitted(MainActivity.this);}
        @JavascriptInterface public boolean notificationsEnabled(){return getSystemService(android.app.NotificationManager.class).areNotificationsEnabled();}
        @JavascriptInterface public void requestPermissions(){runOnUiThread(()->permissions());}
        @JavascriptInterface public void stopRinging(){runOnUiThread(()->startService(new Intent(MainActivity.this,AlarmService.class).setAction(AlarmService.DISMISS)));}
        @JavascriptInterface public void bedside(boolean enabled){runOnUiThread(()->{if(enabled)getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);});}
    }
    @Override protected void onDestroy(){if(web!=null){web.removeJavascriptInterface("TGGNative");web.destroy();web=null;}super.onDestroy();}
}

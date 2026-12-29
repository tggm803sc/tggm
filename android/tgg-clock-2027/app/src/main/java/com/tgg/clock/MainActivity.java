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
import android.webkit.*;
import android.widget.Toast;

public class MainActivity extends Activity {
    private WebView web;private boolean exactPreviously;
    @Override public void onCreate(Bundle state){
        super.onCreate(state);exactPreviously=AlarmEngine.permitted(this);
        web=new WebView(this);setContentView(web);
        web.setBackgroundColor(0xff10110f);
        WebSettings s=web.getSettings();s.setJavaScriptEnabled(true);s.setDomStorageEnabled(true);s.setAllowFileAccess(false);s.setAllowContentAccess(false);s.setBlockNetworkLoads(true);s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        web.addJavascriptInterface(new NativeBridge(),"TGGNative");
        web.setWebViewClient(new WebViewClient(){
            @Override public boolean shouldOverrideUrlLoading(WebView view,WebResourceRequest request){return !request.getUrl().toString().equals("file:///android_asset/clock.html");}
        });
        web.loadUrl("file:///android_asset/clock.html");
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

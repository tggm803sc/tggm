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
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import android.provider.OpenableColumns;
import android.database.Cursor;
import android.os.Handler;
import android.os.Looper;
import android.media.Ringtone;
import android.media.RingtoneManager;
import android.media.AudioAttributes;
import org.json.JSONObject;
import java.util.ArrayList;

public class MainActivity extends Activity {
    private WebView web;private TextView loading;private boolean exactPreviously;
    private SpeechRecognizer speech;private volatile boolean onDeviceVoice;private Ringtone sample;
    private final Handler handler=new Handler(Looper.getMainLooper());
    private static final int MIC_REQUEST=18,SOUND_PICK=19;
    @Override public void onCreate(Bundle state){
        super.onCreate(state);exactPreviously=AlarmEngine.permitted(this);
        try{onDeviceVoice=Build.VERSION.SDK_INT>=31&&SpeechRecognizer.isOnDeviceRecognitionAvailable(this);}catch(Exception e){onDeviceVoice=false;}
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
                view.evaluateJavascript("(function(){var el=document.getElementById('main-time');return !!(el && el.textContent && el.textContent.indexOf('--:--:--')<0 && document.getElementById('view-clock') && document.getElementById('face-select').options.length===6 && document.getElementById('star-command'));})()",result->{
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
    @Override public void onRequestPermissionsResult(int code,String[] names,int[] result){
        super.onRequestPermissionsResult(code,names,result);
        if(code==MIC_REQUEST){
            if(result.length>0&&result[0]==PackageManager.PERMISSION_GRANTED)startVoice();
            else voiceResult("","Microphone permission declined. You can type a command.");
            return;
        }
        if(code==7&&Build.VERSION.SDK_INT>=31&&!AlarmEngine.permitted(this)){
            try{startActivity(new Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM,Uri.parse("package:"+getPackageName())));}catch(Exception ignored){}
        }
        refresh();
    }
    private void refresh(){if(web!=null)web.evaluateJavascript("if(window.tggRefreshNative)window.tggRefreshNative()",null);}
    private void voiceResult(String transcript,String message){
        if(web!=null)web.evaluateJavascript("if(window.tggVoiceResult)window.tggVoiceResult("+JSONObject.quote(transcript)+","+JSONObject.quote(message)+")",null);
    }
    private void releaseVoice(){if(speech!=null){try{speech.destroy();}catch(Exception ignored){}speech=null;}}
    private void startVoice(){
        if(!onDeviceVoice){voiceResult("","On-device speech is unavailable. Type the command instead.");return;}
        if(checkSelfPermission(Manifest.permission.RECORD_AUDIO)!=PackageManager.PERMISSION_GRANTED){
            requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO},MIC_REQUEST);return;
        }
        if(speech!=null){voiceResult("","Already listening…");return;}
        try{
            speech=SpeechRecognizer.createOnDeviceSpeechRecognizer(this);
            speech.setRecognitionListener(new RecognitionListener(){
                @Override public void onReadyForSpeech(Bundle b){voiceResult("","Listening…");}
                @Override public void onBeginningOfSpeech(){}
                @Override public void onRmsChanged(float rms){}
                @Override public void onBufferReceived(byte[] b){}
                @Override public void onEndOfSpeech(){voiceResult("","Processing on device…");}
                @Override public void onError(int error){releaseVoice();voiceResult("","Speech unavailable or no match ("+error+"). Try again or type.");}
                @Override public void onResults(Bundle b){
                    ArrayList<String> words=b.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
                    String transcript=words==null||words.isEmpty()?"":words.get(0);
                    releaseVoice();voiceResult(transcript,transcript.isEmpty()?"No speech recognized. Type or try again.":"Review your transcript, then tap Run command.");
                }
                @Override public void onPartialResults(Bundle b){}
                @Override public void onEvent(int event,Bundle b){}
            });
            Intent request=new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
            request.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL,RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
            request.putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE,true);
            request.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS,false);
            request.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS,1);
            speech.startListening(request);
        }catch(Exception e){releaseVoice();voiceResult("","On-device recognition could not start. Type a command instead.");}
    }
    private void pickSound(){
        Intent i=new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("audio/*").putExtra(Intent.EXTRA_LOCAL_ONLY,true);
        i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION|Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION);
        try{startActivityForResult(i,SOUND_PICK);}catch(Exception e){Toast.makeText(this,"Audio picker is unavailable.",Toast.LENGTH_SHORT).show();}
    }
    @Override public void onActivityResult(int request,int result,Intent data){
        super.onActivityResult(request,result,data);
        if(request!=SOUND_PICK||result!=RESULT_OK||data==null||data.getData()==null)return;
        Uri uri=data.getData();String name="Personal audio";
        if(!"content".equals(uri.getScheme())){Toast.makeText(this,"Choose a local audio document.",Toast.LENGTH_LONG).show();return;}
        try{
            getContentResolver().takePersistableUriPermission(uri,Intent.FLAG_GRANT_READ_URI_PERMISSION);
            try(Cursor c=getContentResolver().query(uri,new String[]{OpenableColumns.DISPLAY_NAME},null,null,null)){
                if(c!=null&&c.moveToFirst()&&c.getString(0)!=null)name=c.getString(0);
            }catch(Exception ignored){}
            AlarmSound.set(this,uri,name);refresh();
            Toast.makeText(this,"Personal alarm audio saved.",Toast.LENGTH_SHORT).show();
        }catch(Exception e){Toast.makeText(this,"This audio document cannot be retained. Choose another file.",Toast.LENGTH_LONG).show();}
    }
    private void stopSample(){if(sample!=null){try{sample.stop();}catch(Exception ignored){}sample=null;}}
    private void previewSound(){
        stopSample();
        try{
            Uri uri=AlarmSound.uri(this);if(uri==null)uri=RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM);
            sample=RingtoneManager.getRingtone(this,uri);
            if(sample==null)throw new IllegalStateException("audio unavailable");
            sample.setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).build());sample.play();
            final Ringtone playing=sample;
            handler.postDelayed(()->{if(sample==playing)stopSample();},4000);
        }catch(Exception e){stopSample();Toast.makeText(this,"Cannot preview selected audio. Try another file.",Toast.LENGTH_SHORT).show();}
    }
    public final class NativeBridge {
        @JavascriptInterface public String getAlarms(){return AlarmEngine.alarms(MainActivity.this).toString();}
        @JavascriptInterface public String syncAlarms(String json){return AlarmEngine.sync(MainActivity.this,json);}
        @JavascriptInterface public boolean canSchedule(){return AlarmEngine.permitted(MainActivity.this);}
        @JavascriptInterface public boolean notificationsEnabled(){return getSystemService(android.app.NotificationManager.class).areNotificationsEnabled();}
        @JavascriptInterface public void requestPermissions(){runOnUiThread(()->permissions());}
        @JavascriptInterface public void stopRinging(){runOnUiThread(()->startService(new Intent(MainActivity.this,AlarmService.class).setAction(AlarmService.DISMISS)));}
        @JavascriptInterface public boolean voiceAvailable(){return onDeviceVoice;}
        @JavascriptInterface public void listen(){runOnUiThread(()->startVoice());}
        @JavascriptInterface public String alarmSoundName(){return AlarmSound.name(MainActivity.this);}
        @JavascriptInterface public void chooseAlarmSound(){runOnUiThread(()->pickSound());}
        @JavascriptInterface public void previewAlarmSound(){runOnUiThread(()->previewSound());}
        @JavascriptInterface public void clearAlarmSound(){AlarmSound.clear(MainActivity.this);}
        @JavascriptInterface public void bedside(boolean enabled){runOnUiThread(()->{if(enabled)getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);});}
    }
    @Override protected void onPause(){super.onPause();releaseVoice();stopSample();}
    @Override protected void onDestroy(){releaseVoice();stopSample();handler.removeCallbacksAndMessages(null);if(web!=null){web.removeJavascriptInterface("TGGNative");web.destroy();web=null;}super.onDestroy();}
}

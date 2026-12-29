package com.tgg.clock;

import android.app.*;
import android.content.Intent;
import android.media.AudioAttributes;
import android.media.Ringtone;
import android.media.MediaPlayer;
import android.net.Uri;
import android.media.RingtoneManager;
import android.os.*;
import java.util.ArrayDeque;

public class AlarmService extends Service {
    static final String RING="com.tgg.clock.RING",DISMISS="com.tgg.clock.DISMISS",SNOOZE="com.tgg.clock.SNOOZE";
    private static final String CHANNEL="tgg_alarm_v1";
    private static final int NOTIFICATION=2077;
    private final ArrayDeque<Intent> queue=new ArrayDeque<>();
    private Intent current;private Ringtone ringtone;private MediaPlayer custom;private Vibrator vibrator;private PowerManager.WakeLock wake;
    private final Handler handler=new Handler(Looper.getMainLooper());
    @Override public IBinder onBind(Intent i){return null;}
    @Override public void onCreate(){
        super.onCreate();NotificationChannel ch=new NotificationChannel(CHANNEL,"TGG alarms",NotificationManager.IMPORTANCE_HIGH);ch.setSound(null,null);ch.enableVibration(false);ch.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);getSystemService(NotificationManager.class).createNotificationChannel(ch);
    }
    private PendingIntent action(String action,int code){return PendingIntent.getService(this,code,new Intent(this,AlarmService.class).setAction(action),PendingIntent.FLAG_IMMUTABLE|PendingIntent.FLAG_UPDATE_CURRENT);}
    private Notification notification(String name){
        PendingIntent open=PendingIntent.getActivity(this,0,new Intent(this,MainActivity.class).setFlags(Intent.FLAG_ACTIVITY_NEW_TASK|Intent.FLAG_ACTIVITY_CLEAR_TOP),PendingIntent.FLAG_IMMUTABLE|PendingIntent.FLAG_UPDATE_CURRENT);
        return new Notification.Builder(this,CHANNEL).setSmallIcon(android.R.drawable.ic_lock_idle_alarm).setContentTitle(name).setContentText("TGG Clock · Alarm ringing").setCategory(Notification.CATEGORY_ALARM).setVisibility(Notification.VISIBILITY_PUBLIC).setOngoing(true).setContentIntent(open).addAction(new Notification.Action.Builder(null,"Snooze 5 min",action(SNOOZE,1)).build()).addAction(new Notification.Action.Builder(null,"Dismiss",action(DISMISS,2)).build()).build();
    }
    private void begin(Intent i){
        current=i;startForeground(NOTIFICATION,notification(i.getStringExtra("name")==null?"TGG Alarm":i.getStringExtra("name")));
        try{wake=getSystemService(PowerManager.class).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK,"TGGClock:Alarm");wake.acquire(10*60*1000L);}catch(Exception ignored){}
        if(!startPersonalAudio())startDefaultAudio();
        try{vibrator=getSystemService(Vibrator.class);if(vibrator!=null&&vibrator.hasVibrator())vibrator.vibrate(VibrationEffect.createWaveform(new long[]{0,700,400,700,1500},0));}catch(Exception ignored){}
    }
    private void startDefaultAudio(){
        try{ringtone=RingtoneManager.getRingtone(this,RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM));if(ringtone==null)ringtone=RingtoneManager.getRingtone(this,RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION));if(ringtone!=null){ringtone.setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build());if(Build.VERSION.SDK_INT>=28)ringtone.setLooping(true);ringtone.play();}}catch(Exception ignored){}
    }
    private void releaseCustom(){if(custom!=null){try{custom.release();}catch(Exception ignored){}custom=null;}}
    private boolean startPersonalAudio(){
        Uri uri=AlarmSound.uri(this);if(uri==null)return false;
        try{
            MediaPlayer player=new MediaPlayer();custom=player;
            player.setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).setContentType(AudioAttributes.CONTENT_TYPE_MUSIC).build());
            player.setDataSource(this,uri);player.setLooping(true);
            player.setOnPreparedListener(p->{if(custom==p&&current!=null){try{p.start();}catch(Exception e){releaseCustom();startDefaultAudio();}}});
            player.setOnErrorListener((p,w,e)->{if(custom==p&&current!=null){releaseCustom();startDefaultAudio();}return true;});
            player.prepareAsync();
            handler.postDelayed(()->{if(custom==player&&current!=null){try{if(player.isPlaying())return;}catch(Exception ignored){}releaseCustom();startDefaultAudio();}},4000);
            return true;
        }catch(Exception e){releaseCustom();return false;}
    }
    private void silence(){releaseCustom();handler.removeCallbacksAndMessages(null);if(ringtone!=null){ringtone.stop();ringtone=null;}if(vibrator!=null){vibrator.cancel();vibrator=null;}if(wake!=null&&wake.isHeld())wake.release();wake=null;}
    private void finishCurrent(boolean snooze){
        if(snooze&&current!=null&&!AlarmEngine.snooze(this,current.getStringExtra("id"),current.getStringExtra("name")))return;
        silence();current=null;Intent next=queue.pollFirst();if(next!=null)begin(next);else{stopForeground(STOP_FOREGROUND_REMOVE);stopSelf();}
    }
    @Override public int onStartCommand(Intent i,int flags,int startId){
        if(i==null){stopSelf();return START_NOT_STICKY;}String a=i.getAction();
        if(RING.equals(a)){if(current==null)begin(i);else queue.addLast(i);}else if(DISMISS.equals(a)){finishCurrent(false);}else if(SNOOZE.equals(a)){finishCurrent(true);}else stopSelf();
        return START_NOT_STICKY;
    }
    @Override public void onDestroy(){silence();super.onDestroy();}
}

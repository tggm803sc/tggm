package com.tgg.clock;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.util.Log;
import org.json.JSONObject;

public class AlarmReceiver extends BroadcastReceiver {
    @Override public void onReceive(Context c,Intent intent){
        if(!AlarmEngine.FIRE.equals(intent.getAction())){AlarmEngine.reschedule(c);return;}
        JSONObject alarm=AlarmEngine.take(c,intent.getStringExtra("id"),intent.getBooleanExtra("snooze",false),intent.getLongExtra("at",0));
        if(alarm==null)return;
        try {c.startForegroundService(new Intent(c,AlarmService.class).setAction(AlarmService.RING).putExtra("id",alarm.optString("id")).putExtra("name",alarm.optString("name","Alarm")));}
        catch(Exception e){Log.e("TGGClock","Unable to start alarm service",e);}
    }
}

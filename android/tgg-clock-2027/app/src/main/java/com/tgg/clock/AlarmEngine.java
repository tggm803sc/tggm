package com.tgg.clock;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Build;
import org.json.JSONArray;
import org.json.JSONObject;
import java.util.Calendar;
import java.util.HashSet;
import java.util.Set;

final class AlarmEngine {
    static final String FIRE="com.tgg.clock.FIRE";
    private static SharedPreferences prefs(Context c){return c.getSharedPreferences("native_alarm_store",Context.MODE_PRIVATE);}
    static synchronized JSONArray alarms(Context c){return read(c,"alarms");}
    private static JSONArray read(Context c,String key){try{return new JSONArray(prefs(c).getString(key,"[]"));}catch(Exception e){return new JSONArray();}}
    private static void write(Context c,String key,JSONArray a){prefs(c).edit().putString(key,a.toString()).commit();}
    static boolean permitted(Context c){AlarmManager m=c.getSystemService(AlarmManager.class);return m!=null&&(Build.VERSION.SDK_INT<31||m.canScheduleExactAlarms());}
    static long nextAt(String time,String repeat,long now){
        if(time==null||!time.matches("([01]\\d|2[0-3]):[0-5]\\d"))return -1;
        int hour=Integer.parseInt(time.substring(0,2)),min=Integer.parseInt(time.substring(3,5));
        Calendar date=Calendar.getInstance();date.setTimeInMillis(now);date.set(Calendar.HOUR_OF_DAY,hour);date.set(Calendar.MINUTE,min);date.set(Calendar.SECOND,0);date.set(Calendar.MILLISECOND,0);
        for(int i=0;i<8;i++){int day=date.get(Calendar.DAY_OF_WEEK);boolean weekday=day>=Calendar.MONDAY&&day<=Calendar.FRIDAY;
            if(date.getTimeInMillis()>now&&(!repeat.equals("weekdays")&&!repeat.equals("weekends")||repeat.equals("weekdays")&&weekday||repeat.equals("weekends")&&!weekday))return date.getTimeInMillis();
            date.add(Calendar.DAY_OF_YEAR,1);date.set(Calendar.HOUR_OF_DAY,hour);date.set(Calendar.MINUTE,min);
        }return -1;
    }
    private static Intent intent(Context c,String id,boolean snooze){
        return new Intent(c,AlarmReceiver.class).setAction(FIRE).setData(Uri.parse("tgg-clock://alarm/"+(snooze?"snooze/":"regular/")+Uri.encode(id))).putExtra("id",id).putExtra("snooze",snooze);
    }
    private static PendingIntent pending(Context c,String id,boolean snooze,long at,int flag){return PendingIntent.getBroadcast(c,0,intent(c,id,snooze).putExtra("at",at),flag|PendingIntent.FLAG_IMMUTABLE);}
    private static void cancel(Context c,String id,boolean snooze){PendingIntent p=pending(c,id,snooze,0,PendingIntent.FLAG_NO_CREATE);if(p!=null){AlarmManager m=c.getSystemService(AlarmManager.class);if(m!=null)m.cancel(p);p.cancel();}}
    private static boolean schedule(Context c,String id,boolean snooze,long at){
        if(at<=System.currentTimeMillis()||!permitted(c))return false;
        try{
            PendingIntent display=PendingIntent.getActivity(c,0,new Intent(c,MainActivity.class),PendingIntent.FLAG_IMMUTABLE|PendingIntent.FLAG_UPDATE_CURRENT);
            c.getSystemService(AlarmManager.class).setAlarmClock(new AlarmManager.AlarmClockInfo(at,display),pending(c,id,snooze,at,PendingIntent.FLAG_UPDATE_CURRENT));return true;
        }catch(SecurityException|IllegalArgumentException e){return false;}
    }
    static synchronized String sync(Context c,String raw){
        try{
            JSONArray input=new JSONArray(raw),newList=new JSONArray();Set<String> ids=new HashSet<>();
            if(input.length()>100)return "LIMIT";
            for(int i=0;i<input.length();i++){
                JSONObject a=input.getJSONObject(i);String id=a.optString("id"),time=a.optString("time"),repeat=a.optString("repeat","daily"),name=a.optString("name","Alarm");
                if(id.isEmpty()||id.length()>100||!ids.add(id)||!time.matches("([01]\\d|2[0-3]):[0-5]\\d")||!(repeat.equals("daily")||repeat.equals("weekdays")||repeat.equals("weekends")||repeat.equals("once")))return "INVALID";
                JSONObject entry=new JSONObject();entry.put("id",id);entry.put("time",time);entry.put("repeat",repeat);entry.put("name",name.substring(0,Math.min(50,name.length())));entry.put("enabled",a.optBoolean("enabled"));newList.put(entry);
            }
            JSONArray old=alarms(c);for(int i=0;i<old.length();i++)cancel(c,old.optJSONObject(i).optString("id"),false);
            // Cancel snoozes associated with removed or disabled alarms.
            JSONArray snoozes=read(c,"snoozes"),kept=new JSONArray();
            for(int i=0;i<snoozes.length();i++){JSONObject z=snoozes.optJSONObject(i);if(z==null)continue;boolean keep=false;for(int j=0;j<newList.length();j++){JSONObject a=newList.optJSONObject(j);if(a.optString("id").equals(z.optString("id"))){boolean wasEnabled=false;for(int k=0;k<old.length();k++){JSONObject prior=old.optJSONObject(k);if(prior!=null&&prior.optString("id").equals(a.optString("id"))){wasEnabled=prior.optBoolean("enabled");break;}}if(a.optBoolean("enabled")||!wasEnabled&&"once".equals(a.optString("repeat"))){keep=true;break;}}}if(keep)kept.put(z);else cancel(c,z.optString("id"),true);}
            write(c,"snoozes",kept);write(c,"alarms",newList);boolean ok=reschedule(c);
            return !permitted(c)?"PERMISSION_REQUIRED":ok?"SCHEDULED":"SCHEDULING_FAILED";
        }catch(Exception e){return "INVALID";}
    }
    static synchronized boolean reschedule(Context c){
        JSONArray a=alarms(c);long now=System.currentTimeMillis();boolean ok=true;
        for(int i=0;i<a.length();i++){JSONObject item=a.optJSONObject(i);if(item==null)continue;String id=item.optString("id");cancel(c,id,false);
            long at=item.optBoolean("enabled")?nextAt(item.optString("time"),item.optString("repeat","daily"),now):0;
            boolean scheduled=at>0&&schedule(c,id,false,at);if(item.optBoolean("enabled")&&!scheduled)ok=false;
            try{item.put("scheduledAt",scheduled?at:0);}catch(Exception ignored){}
        }
        write(c,"alarms",a);
        JSONArray z=read(c,"snoozes"),keep=new JSONArray();
        for(int i=0;i<z.length();i++){JSONObject item=z.optJSONObject(i);if(item==null)continue;String id=item.optString("id");long at=item.optLong("at");cancel(c,id,true);if(at>now){keep.put(item);if(!schedule(c,id,true,at))ok=false;}}
        write(c,"snoozes",keep);return ok;
    }
    static synchronized JSONObject take(Context c,String id,boolean snooze,long at){
        if(id==null||at<=0)return null;
        if(snooze){JSONArray list=read(c,"snoozes"),kept=new JSONArray();JSONObject hit=null;for(int i=0;i<list.length();i++){JSONObject a=list.optJSONObject(i);if(a==null)continue;if(id.equals(a.optString("id"))&&a.optLong("at")==at)hit=a;else kept.put(a);}write(c,"snoozes",kept);return hit;}
        JSONArray list=alarms(c);JSONObject hit=null;
        for(int i=0;i<list.length();i++){JSONObject a=list.optJSONObject(i);if(a==null||!id.equals(a.optString("id"))||!a.optBoolean("enabled")||a.optLong("scheduledAt")!=at)continue;hit=a;try{if("once".equals(a.optString("repeat")))a.put("enabled",false);}catch(Exception ignored){}break;}
        if(hit!=null){
            long next=hit.optBoolean("enabled")?nextAt(hit.optString("time"),hit.optString("repeat"),System.currentTimeMillis()):0;
            try{hit.put("scheduledAt",next>0&&schedule(c,id,false,next)?next:0);}catch(Exception ignored){}
            write(c,"alarms",list);
        }
        return hit;
    }
    static synchronized boolean snooze(Context c,String id,String name){
        if(id==null||id.isEmpty()||!permitted(c))return false;
        long at=System.currentTimeMillis()+5*60*1000L;JSONArray list=read(c,"snoozes"),keep=new JSONArray();
        for(int i=0;i<list.length();i++){JSONObject a=list.optJSONObject(i);if(a!=null&&!id.equals(a.optString("id")))keep.put(a);}
        try{JSONObject z=new JSONObject();z.put("id",id);z.put("name",name);z.put("at",at);keep.put(z);if(!schedule(c,id,true,at))return false;write(c,"snoozes",keep);return true;}catch(Exception e){return false;}
    }
}

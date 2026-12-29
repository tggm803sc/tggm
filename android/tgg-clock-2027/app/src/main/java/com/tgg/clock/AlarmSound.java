package com.tgg.clock;

import android.content.Context;
import android.content.SharedPreferences;
import android.content.Intent;
import android.net.Uri;

final class AlarmSound {
    private static SharedPreferences prefs(Context c){return c.getSharedPreferences("tgg_alarm_sound",Context.MODE_PRIVATE);}
    static Uri uri(Context c){String value=prefs(c).getString("uri","");return value.isEmpty()?null:Uri.parse(value);}
    static String name(Context c){return prefs(c).getString("name","System alarm sound");}
    static void set(Context c,Uri uri,String name){
        Uri old=uri(c);
        prefs(c).edit().putString("uri",uri.toString()).putString("name",name).apply();
        if(old!=null&&!old.equals(uri))release(c,old);
    }
    static void clear(Context c){Uri old=uri(c);prefs(c).edit().clear().apply();if(old!=null)release(c,old);}
    private static void release(Context c,Uri uri){try{c.getContentResolver().releasePersistableUriPermission(uri,Intent.FLAG_GRANT_READ_URI_PERMISSION);}catch(Exception ignored){}}
}

package com.tgg.screencontroller;
import java.net.URI;
import java.util.*;
final class Policy {
 static final String STUDIO="com.tgg.gamestudio";
 static final Set<String> SCREENS=new HashSet<>(Arrays.asList("HOME","WORLD","HOUSE","CHARACTER","VEHICLE","STAR","BETA","GITHUB","CONNECT"));
 static final Set<String> SAFE_BUTTONS=new HashSet<>(Arrays.asList("Home","World Builder","House / Build Buy","Character Lab","Vehicle Studio","Star AI / Tasks","Mobile Beta Test","GitHub","PC Connect","Rotate 90°","Erase mode","Undo last"));
 static final String[] TOOLS={"World Builder","House / Build Buy","Character Lab","Vehicle Studio"};
 static final String[] EXPECT={"WORLD","HOUSE","CHARACTER","VEHICLE"};
 static boolean allowed(String pkg){return STUDIO.equals(pkg);}
 static boolean safeButton(String value){return SAFE_BUTTONS.contains(value);}
 static boolean canType(String screen,boolean password,boolean editable,String hint){
  return !password&&editable&&("CHARACTER".equals(screen)||"VEHICLE".equals(screen)||("STAR".equals(screen)&&"Improve the family house lighting".equals(hint)));
 }
 static boolean endpoint(String input){
  try{URI u=new URI(input);String h=u.getHost();return "https".equals(u.getScheme())&&h!=null&&h.endsWith(".ts.net")&&u.getUserInfo()==null&&u.getQuery()==null&&u.getFragment()==null&&(u.getPath().isEmpty()||"/".equals(u.getPath()))&&(u.getPort()==-1||u.getPort()==443);}catch(Exception e){return false;}
 }
 static boolean grid(String screen,String description){return ("WORLD".equals(screen)||"HOUSE".equals(screen))&&"Ten by ten touch design grid".equals(description);}
 static boolean active(long now,long until,boolean armed){return armed&&now<until;}
}

package com.tgg.screencontroller;
import android.accessibilityservice.*;
import android.os.*;
import android.content.*;
import android.graphics.*;
import android.graphics.drawable.GradientDrawable;
import android.view.*;
import android.view.accessibility.*;
import android.widget.*;
import java.util.*;

public class ControllerService extends AccessibilityService {
 static ControllerService instance;
 private Handler h=new Handler(Looper.getMainLooper());
 private WindowManager wm; private LinearLayout panel; private TextView status; private View cursor;
 private boolean armed=false,running=false,seenStudio=false; private long deadline,launchLimit,unsupportedSince; private int generation,px,py,next=0; private String prepared="";
 private final StringBuilder audit=new StringBuilder(); private String latest="Idle";
 private int dp(int n){return Math.round(n*getResources().getDisplayMetrics().density);}
 @Override protected void onServiceConnected(){instance=this;wm=(WindowManager)getSystemService(WINDOW_SERVICE);}
 @Override public void onAccessibilityEvent(AccessibilityEvent e){if(!armed)return; // Only package identity is inspected outside Studio.
  CharSequence pkg=e.getPackageName();if(pkg!=null&&Policy.allowed(pkg.toString()))check();
 }
 @Override public void onInterrupt(){stop("Android interrupted service");}
 @Override public boolean onUnbind(Intent intent){stop("Service disconnected");instance=null;return super.onUnbind(intent);}
 @Override public void onDestroy(){stop("Service disabled");instance=null;super.onDestroy();}
 String report(){return latest+"\n"+audit.toString();}
 void arm(String text){stop("Reset");audit.setLength(0);prepared=text==null?"":text.substring(0,Math.min(500,text.length()));armed=true;seenStudio=false;unsupportedSince=0;deadline=SystemClock.elapsedRealtime()+300000;launchLimit=SystemClock.elapsedRealtime()+8000;record("Armed by owner; five-minute limit");h.post(watch);}
 void stop(String reason){armed=false;running=false;generation++;prepared="";h.removeCallbacksAndMessages(null);removeOverlay();record(reason);}
 private void record(String message){latest=message;if(audit.length()>5000)audit.delete(0,2000);audit.append(message).append('\n');if(status!=null)status.setText(message);}
 private final Runnable watch=new Runnable(){public void run(){if(!armed)return;check();if(armed)h.postDelayed(this,250);}};
 private AccessibilityNodeInfo root(){android.app.KeyguardManager key=(android.app.KeyguardManager)getSystemService(KEYGUARD_SERVICE);PowerManager power=(PowerManager)getSystemService(POWER_SERVICE);if(key==null||power==null||key.isKeyguardLocked()||!power.isInteractive())return null;AccessibilityNodeInfo r=getRootInActiveWindow();if(r==null||r.getPackageName()==null||!Policy.allowed(r.getPackageName().toString()))return null;return r;}
 private List<AccessibilityNodeInfo> nodes(AccessibilityNodeInfo r){List<AccessibilityNodeInfo> result=new ArrayList<>();if(r==null)return result;ArrayDeque<AccessibilityNodeInfo> q=new ArrayDeque<>();q.add(r);while(!q.isEmpty()&&result.size()<250){AccessibilityNodeInfo n=q.remove();if(n.getPackageName()==null||!Policy.allowed(n.getPackageName().toString()))continue;result.add(n);if("android.webkit.WebView".contentEquals(n.getClassName()==null?"":n.getClassName()))continue;for(int i=0;i<n.getChildCount();i++){AccessibilityNodeInfo c=n.getChild(i);if(c!=null)q.add(c);}}return result;}
 private String val(CharSequence x){return x==null?"":x.toString();}
 private String page(AccessibilityNodeInfo r){if(r==null)return "";String result="";for(AccessibilityNodeInfo n:nodes(r)){if("android.webkit.WebView".equals(val(n.getClassName())))return "";if(!n.isEditable()&&!n.isPassword()){String t=val(n.getText());if(t.startsWith("2027 MOBILE  •  ")){String s=t.substring("2027 MOBILE  •  ".length());if(Policy.SCREENS.contains(s))result=s;}}}return result;}
 private void check(){long now=SystemClock.elapsedRealtime();if(!Policy.active(now,deadline,armed)){stop("Session expired");return;}
  AccessibilityNodeInfo r=root();String s=page(r);if(r==null){if(seenStudio||now>launchLimit)stop("Left approved app");return;}if(s.isEmpty()){if(unsupportedSince==0)unsupportedSince=now;if((seenStudio&&now-unsupportedSince>500)||now>launchLimit&&!seenStudio)stop("Unsupported or embedded browser screen");return;}unsupportedSince=0;seenStudio=true;if(panel==null)showOverlay();
 }
 private GradientDrawable bg(int color){GradientDrawable d=new GradientDrawable();d.setColor(color);d.setCornerRadius(dp(8));return d;}
 private Button btn(String label,Runnable call){Button b=new Button(this);b.setText(label);b.setAllCaps(false);b.setTextSize(12);b.setTextColor(0xfff4e4bd);b.setMinHeight(dp(40));b.setMinWidth(0);b.setPadding(dp(7),0,dp(7),0);b.setBackground(bg(0xff303139));b.setOnClickListener(v->call.run());return b;}
 private void row(String[] labels,Runnable[] actions){LinearLayout line=new LinearLayout(this);for(int i=0;i<labels.length;i++){LinearLayout.LayoutParams p=new LinearLayout.LayoutParams(0,dp(44),1);p.setMargins(dp(2),dp(2),dp(2),dp(2));line.addView(btn(labels[i],actions[i]),p);}panel.addView(line);}
 private WindowManager.LayoutParams lp(int w,int ht,int gravity){WindowManager.LayoutParams p=new WindowManager.LayoutParams(w,ht,WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY,WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE|WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,PixelFormat.TRANSLUCENT);p.gravity=gravity;return p;}
 private void showOverlay(){try{panel=new LinearLayout(this);panel.setOrientation(1);panel.setPadding(dp(5),dp(5),dp(5),dp(5));panel.setBackground(bg(0xf51c1c20));
  status=new TextView(this);status.setTextColor(0xffe1b95e);status.setTextSize(12);status.setText("TGG • "+latest);panel.addView(status);
  row(new String[]{"◀","▲","▼","▶"},new Runnable[]{()->move(-1,0),()->move(0,-1),()->move(0,1),()->move(1,0)});
  row(new String[]{"Click","Type draft","Observe"},new Runnable[]{()->manualClick(),()->type(),()->observe()});
  row(new String[]{"Auto Pilot","Auto Next","Auto Test"},new Runnable[]{()->begin(0,2),()->begin(next,1),()->begin(0,4)});
  Button stop=btn("STOP • Disarm",()->stop("Owner emergency stop"));stop.setBackground(bg(0xff902c2c));panel.addView(stop,new LinearLayout.LayoutParams(-1,dp(44)));
  wm.addView(panel,lp(-1,-2,Gravity.BOTTOM));
  android.util.DisplayMetrics m=getResources().getDisplayMetrics();px=m.widthPixels/2;py=m.heightPixels/3;cursor=new View(this){Paint p=new Paint(3);@Override protected void onDraw(Canvas c){p.setColor(0xffe1b95e);p.setStrokeWidth(3);c.drawLine(0,getHeight()/2f,getWidth(),getHeight()/2f,p);c.drawLine(getWidth()/2f,0,getWidth()/2f,getHeight(),p);}};cursor.setContentDescription("TGG virtual cursor");
  WindowManager.LayoutParams cp=lp(dp(22),dp(22),Gravity.TOP|Gravity.LEFT);cp.flags|=WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE;cp.x=px-dp(11);cp.y=py-dp(11);wm.addView(cursor,cp);
 }catch(Exception e){stop("Overlay unavailable");}}
 private void removeOverlay(){if(wm!=null){if(cursor!=null)try{wm.removeView(cursor);}catch(Exception ignored){}if(panel!=null)try{wm.removeView(panel);}catch(Exception ignored){}}panel=null;cursor=null;status=null;}
 private void move(int dx,int dy){if(running||!armed||cursor==null)return;android.util.DisplayMetrics m=getResources().getDisplayMetrics();px=Math.max(dp(12),Math.min(m.widthPixels-dp(12),px+dx*dp(22)));py=Math.max(dp(30),Math.min(m.heightPixels-dp(12),py+dy*dp(22)));WindowManager.LayoutParams p=(WindowManager.LayoutParams)cursor.getLayoutParams();p.x=px-dp(11);p.y=py-dp(11);wm.updateViewLayout(cursor,p);}
 private boolean withinPanel(int x,int y){if(panel==null)return true;int[] p=new int[2];panel.getLocationOnScreen(p);return x>=p[0]&&x<p[0]+panel.getWidth()&&y>=p[1]&&y<p[1]+panel.getHeight();}
 private void manualClick(){if(running||!armed)return;AccessibilityNodeInfo r=root();String s=page(r);if(s.isEmpty()){stop("Unsupported screen");return;}if(withinPanel(px,py)){record("Move cursor above controller");return;}
  for(AccessibilityNodeInfo n:nodes(r)){Rect b=new Rect();n.getBoundsInScreen(b);if(!n.isVisibleToUser()||!b.contains(px,py))continue;
   if(n.isClickable()&&Policy.safeButton(val(n.getText()))){record(n.performAction(AccessibilityNodeInfo.ACTION_CLICK)?"Clicked "+val(n.getText()):"Click rejected");return;}
   if(Policy.grid(s,val(n.getContentDescription()))){Path path=new Path();path.moveTo(px,py);GestureDescription g=new GestureDescription.Builder().addStroke(new GestureDescription.StrokeDescription(path,0,60)).build();if(!dispatchGesture(g,new GestureResultCallback(){@Override public void onCompleted(GestureDescription gg){if(armed)record("Grid touch delivered");}@Override public void onCancelled(GestureDescription gg){if(armed)record("Grid touch cancelled");}},h))record("Grid touch rejected");return;}
  }record("No approved control at cursor; tap manually instead");
 }
 private void type(){if(running||!armed)return;AccessibilityNodeInfo r=root();String s=page(r);if(s.isEmpty()||prepared.isEmpty()){record("Prepare draft text in controller first");return;}AccessibilityNodeInfo f=r.findFocus(AccessibilityNodeInfo.FOCUS_INPUT);if(f==null||!Policy.allowed(val(f.getPackageName()))||!Policy.canType(s,f.isPassword(),f.isEditable(),val(f.getHintText()))){record("Focus a permitted design/task draft field");return;}Bundle b=new Bundle();b.putCharSequence(AccessibilityNodeInfo.ACTION_ARGUMENT_SET_TEXT_CHARSEQUENCE,prepared);record(f.performAction(AccessibilityNodeInfo.ACTION_SET_TEXT,b)?"Draft text entered; not submitted":"Text rejected");}
 private void observe(){if(running||!armed)return;AccessibilityNodeInfo r=root();String s=page(r);if(s.isEmpty()){stop("Unsupported screen");return;}int count=0;for(AccessibilityNodeInfo n:nodes(r))if(n.isVisibleToUser()&&Policy.safeButton(val(n.getText())))count++;record(s+": "+count+" approved controls visible");}
 private boolean clickExact(String label){if(!armed||!Policy.safeButton(label))return false;AccessibilityNodeInfo r=root();if(page(r).isEmpty())return false;for(AccessibilityNodeInfo n:nodes(r))if(n.isVisibleToUser()&&n.isEnabled()&&n.isClickable()&&label.equals(val(n.getText())))return n.performAction(AccessibilityNodeInfo.ACTION_CLICK);return false;}
 private void begin(int start,int count){if(!armed||running)return;running=true;int g=++generation;record("Starting "+count+" read-only navigation check(s)");navigate(g,start,count,0);}
 private boolean valid(int g){return armed&&running&&g==generation&&Policy.active(SystemClock.elapsedRealtime(),deadline,armed);}
 private void fail(String why){running=false;generation++;record("Stopped: "+why);}
 private void navigate(int g,int index,int remaining,int phase){if(!valid(g))return;AccessibilityNodeInfo r=root();String s=page(r);if(s.isEmpty()){stop("Left supported screen");return;}if(remaining==0){running=false;record("PASS: all requested navigation checks");return;}
  int i=index%Policy.TOOLS.length;
  if(phase==0){if(!"HOME".equals(s)){if(!clickExact("Home")){fail("Home button unavailable");return;}h.postDelayed(()->navigate(g,index,remaining,1),650);}else navigate(g,index,remaining,1);}
  else if(phase==1){if(!"HOME".equals(s)||!clickExact(Policy.TOOLS[i])){fail("Expected Home / "+Policy.TOOLS[i]);return;}h.postDelayed(()->navigate(g,index,remaining,2),800);}
  else if(phase==2){if(!Policy.EXPECT[i].equals(s)){fail("Expected "+Policy.EXPECT[i]+", observed "+s);return;}record("PASS: "+Policy.TOOLS[i]);next=(i+1)%Policy.TOOLS.length;if(!clickExact("Home")){fail("Return Home unavailable");return;}h.postDelayed(()->navigate(g,index+1,remaining-1,3),650);}
  else {if(!"HOME".equals(s)){fail("Return Home verification failed");return;}navigate(g,index,remaining,0);}
 }
}

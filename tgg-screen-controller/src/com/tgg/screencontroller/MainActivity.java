package com.tgg.screencontroller;
import android.app.*;
import android.os.*;
import android.content.*;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.provider.Settings;
import android.text.InputType;
import android.view.*;
import android.widget.*;
import java.net.*;
import java.io.*;
import java.nio.charset.StandardCharsets;
import org.json.*;

public class MainActivity extends Activity {
 final int BG=0xff101114,GOLD=0xffe1b95e,WHITE=0xfff5f2e9,MUTED=0xffb8b8bd;LinearLayout body;TextView state,output;EditText draft,connect,secret,ollama,model,prompt;boolean busy=false;
 int dp(int x){return Math.round(x*getResources().getDisplayMetrics().density);}
 GradientDrawable bg(int color){GradientDrawable d=new GradientDrawable();d.setColor(color);d.setCornerRadius(dp(12));return d;}
 TextView text(String s,int size,int color){TextView v=new TextView(this);v.setText(s);v.setTextColor(color);v.setTextSize(size);v.setPadding(dp(3),dp(6),dp(3),dp(6));body.addView(v);return v;}
 void title(String s){TextView t=text(s,23,GOLD);t.setTypeface(null,Typeface.BOLD);}
 Button button(String s,Runnable cb){Button b=new Button(this);b.setText(s);b.setAllCaps(false);b.setTextColor(WHITE);b.setBackground(bg(0xff24262b));b.setMinHeight(dp(49));LinearLayout.LayoutParams p=new LinearLayout.LayoutParams(-1,-2);p.setMargins(0,dp(4),0,dp(4));body.addView(b,p);b.setOnClickListener(v->cb.run());return b;}
 EditText field(String label,String hint,boolean password){text(label,13,MUTED);EditText e=new EditText(this);e.setTextColor(WHITE);e.setHintTextColor(MUTED);e.setHint(hint);e.setTextSize(15);e.setPadding(dp(10),dp(10),dp(10),dp(10));e.setBackground(bg(0xff24262b));if(password)e.setInputType(InputType.TYPE_CLASS_TEXT|InputType.TYPE_TEXT_VARIATION_PASSWORD);body.addView(e);return e;}
 @Override public void onCreate(Bundle b){super.onCreate(b);getWindow().setStatusBarColor(BG);getWindow().setNavigationBarColor(BG);ScrollView sc=new ScrollView(this);sc.setFitsSystemWindows(true);sc.setBackgroundColor(BG);body=new LinearLayout(this);body.setOrientation(1);body.setPadding(dp(17),dp(16),dp(17),dp(24));sc.addView(body);setContentView(sc);
 title("TGG SCREEN CONTROLLER");text("2027 • STAR AUTO PILOT",14,GOLD);state=text("Service disabled",16,WHITE);
 text("This controller can observe accessible labels and operate approved native controls in TGG Game Studio only. It does not capture screenshots, read passwords, use other apps or transmit screen information. Enable the service yourself; sessions stop on app exit or after five minutes.",15,MUTED);
 button("1 · Enable Android Accessibility",()->startActivity(new Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS)));
 draft=field("Virtual keyboard draft buffer (session only)","Optional character or task text",false);
 button("2 · Arm controller & open Game Studio",()->launch());
 Button stop=button("EMERGENCY STOP",()->{ControllerService s=ControllerService.instance;if(s!=null)s.stop("Owner emergency stop");refresh();});stop.setBackground(bg(0xff912b2b));
 button("Refresh last navigation report",()->refresh());output=text("No session yet",14,MUTED);
 title("Private PC connections");text("Manually configure private Tailscale HTTPS Serve endpoints. No Funnel. Check health or request AI advice; no remote commands or model-generated UI actions.",14,MUTED);
 connect=field("TGG CONNECT HTTPS hostname","https://the-studio.example.ts.net",false);
 secret=field("Optional scoped tasks:read token","Session token (not saved)",true);
 button("Check CONNECT health",()->network("health"));button("Read CONNECT task count",()->network("tasks"));
 ollama=field("Private Ollama HTTPS hostname","https://ollama.example.ts.net",false);
 model=field("Installed model","qwen3.5:4b",false);
 prompt=field("Advisory prompt (no screen data sent)","Suggest a test plan for the family house",false);
 button("Ask local Ollama (advice only)",()->network("ollama"));text("TGG FIRST • FREE FIRST • GITHUB FIRST",13,GOLD);
 }
 @Override protected void onResume(){super.onResume();refresh();}
 private void refresh(){if(state==null)return;ControllerService s=ControllerService.instance;state.setText(s==null?"Accessibility service disabled":"Accessibility service connected");if(output!=null)output.setText(s==null?"Enable service to begin":s.report());}
 private void launch(){ControllerService s=ControllerService.instance;if(s==null){Toast.makeText(this,"Enable Accessibility first",0).show();return;}Intent i=getPackageManager().getLaunchIntentForPackage(Policy.STUDIO);if(i==null){Toast.makeText(this,"Install TGG Game Studio 2027 beta first",1).show();return;}new AlertDialog.Builder(this).setTitle("Start a private control session?").setMessage("Five-minute session. Only approved Game Studio navigation, manual design touches and draft typing. Stop instantly using the floating STOP button.").setNegativeButton("Cancel",null).setPositiveButton("Arm & open",(d,w)->{s.arm(draft.getText().toString());draft.setText("");try{startActivity(i);}catch(Exception e){s.stop("Game Studio launch failed");refresh();}}).show();}
 private void network(String type){if(busy){Toast.makeText(this,"Request in progress",0).show();return;}boolean ai=type.equals("ollama");String base=(ai?ollama:connect).getText().toString().trim();if(!Policy.endpoint(base)){Toast.makeText(this,"Use a private HTTPS *.ts.net hostname only",1).show();return;}String path=ai?"/api/generate":type.equals("health")?"/health":"/v1/tasks";String token=type.equals("tasks")?secret.getText().toString():"";if(type.equals("tasks")&&token.isEmpty()){Toast.makeText(this,"Scoped read-only token required",0).show();return;}String m=model.getText().toString().trim(),p=prompt.getText().toString().trim();if(ai&&(m.isEmpty()||p.isEmpty()||p.length()>2000)){Toast.makeText(this,"Enter installed model and prompt (max 2000 characters)",0).show();return;}
 new AlertDialog.Builder(this).setTitle("Send private request?").setMessage(ai?"Only the typed prompt and model name will be sent. AI output is advice only.":"Only the selected CONNECT read request will be sent.").setNegativeButton("Cancel",null).setPositiveButton("Send",(d,w)->{busy=true;new Thread(()->{String result;HttpURLConnection c=null;try{c=(HttpURLConnection)new URL(base.replaceAll("/$","")+path).openConnection();c.setInstanceFollowRedirects(false);c.setConnectTimeout(6000);c.setReadTimeout(ai?60000:8000);if(!token.isEmpty())c.setRequestProperty("Authorization","Bearer "+token);if(ai){JSONObject req=new JSONObject();req.put("model",m);req.put("prompt",p);req.put("stream",false);c.setRequestMethod("POST");c.setDoOutput(true);c.setRequestProperty("Content-Type","application/json");try(OutputStream os=c.getOutputStream()){os.write(req.toString().getBytes(StandardCharsets.UTF_8));}}int code=c.getResponseCode();if(code<200||code>299)throw new IOException("HTTP "+code);ByteArrayOutputStream out=new ByteArrayOutputStream();try(InputStream in=c.getInputStream()){byte[] a=new byte[2048];int n;while((n=in.read(a))!=-1){if(out.size()+n>65536)throw new IOException("Response too large");out.write(a,0,n);}}JSONObject res=new JSONObject(out.toString("UTF-8"));if(ai)result=res.optString("response","No advice returned");else if(type.equals("tasks")){JSONArray tasks=res.optJSONArray("tasks");if(tasks==null)throw new IOException("Unexpected ledger response");result="Scoped task count: "+tasks.length();}else result="CONNECT health: "+(res.optBoolean("ok")?"OK":"not confirmed");}catch(Exception e){result="Request failed: "+e.getClass().getSimpleName();}finally{if(c!=null)c.disconnect();}String text=result;runOnUiThread(()->{busy=false;if(!isFinishing())new AlertDialog.Builder(this).setTitle(ai?"Ollama advice":"CONNECT result").setMessage(text).setPositiveButton("Close",null).show();});}).start();}).show();}
}

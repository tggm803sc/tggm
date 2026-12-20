package com.tgg.screencontroller;
public class PolicyTest {
 static int count=0;
 static void check(boolean b){if(!b)throw new AssertionError("check "+(count+1));count++;}
 public static void main(String[] args){
 check(Policy.allowed("com.tgg.gamestudio"));check(!Policy.allowed("com.android.settings"));check(!Policy.allowed("com.tgg.gamestudio.fake"));check(!Policy.allowed(null));
 check(Policy.safeButton("House / Build Buy"));check(!Policy.safeButton("Submit"));check(!Policy.safeButton("CONNECT request"));check(!Policy.safeButton("GitHub issue draft"));check(!Policy.safeButton("Save design offline"));
 check(Policy.canType("STAR",false,true,"Improve the family house lighting"));check(!Policy.canType("CONNECT",false,true,""));check(!Policy.canType("STAR",true,true,"Improve the family house lighting"));check(!Policy.canType("STAR",false,true,"Other"));check(!Policy.canType("CHARACTER",false,false,""));
 check(Policy.grid("HOUSE","Ten by ten touch design grid"));check(!Policy.grid("BETA","Ten by ten touch design grid"));
 check(Policy.endpoint("https://the-studio.example.ts.net"));check(!Policy.endpoint("http://the-studio.example.ts.net"));check(!Policy.endpoint("https://the-studio.example.ts.net.evil.com"));check(!Policy.endpoint("https://evil.com"));check(!Policy.endpoint("https://a.ts.net@evil.com"));check(!Policy.endpoint("https://a.ts.net/path"));check(!Policy.endpoint("https://a.ts.net:8080"));check(!Policy.endpoint("https://a.ts.net?q=1"));
 check(Policy.active(99,100,true));check(!Policy.active(100,100,true));check(!Policy.active(99,100,false));
 System.out.println(count+" deterministic policy tests passed");
 }
}

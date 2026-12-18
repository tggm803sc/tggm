import {NextRequest,NextResponse} from "next/server";
import {db} from "@/lib/db";
import {requirePlayer} from "@/lib/world/auth";
import {parseWebsiteDocument} from "@/lib/websites/project";
import type {Prisma} from "@prisma/client";
export const dynamic="force-dynamic";
const headers={"cache-control":"no-store"};
export async function GET(request:NextRequest){
 const player=await requirePlayer(request); if(!player)return NextResponse.json({error:"unauthenticated"},{status:401,headers});
 try {const projects=await db.tggWebsiteProject.findMany({where:{ownerId:player.id},orderBy:{updatedAt:"desc"},select:{id:true,slug:true,name:true,revision:true,updatedAt:true}});return NextResponse.json({ok:true,projects},{headers});}
 catch{return NextResponse.json({error:"database_unavailable"},{status:503,headers});}
}
export async function POST(request:NextRequest){
 const player=await requirePlayer(request);if(!player)return NextResponse.json({error:"unauthenticated"},{status:401,headers});
 let body:unknown;try{body=await request.json()}catch{return NextResponse.json({error:"invalid_json"},{status:400,headers})}
 const parsed=parseWebsiteDocument(body);if(!parsed.ok)return NextResponse.json({error:parsed.error},{status:400,headers});
 try{
  const project=await db.tggWebsiteProject.create({data:{ownerId:player.id,slug:parsed.value.slug,name:parsed.value.name,revision:1,document:parsed.value as Prisma.InputJsonValue,revisions:{create:{editorId:player.id,revision:1,document:parsed.value as Prisma.InputJsonValue}}},select:{id:true,slug:true,name:true,revision:true,updatedAt:true}});
  return NextResponse.json({ok:true,project},{status:201,headers});
 }catch(error){if((error as {code?:string}).code==="P2002")return NextResponse.json({error:"slug_already_exists"},{status:409,headers});return NextResponse.json({error:"database_unavailable"},{status:503,headers});}
}

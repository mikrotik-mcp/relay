// Relay's local, texture-free renderer uses the Agents Kit LiveKit shader foundation.
import { useState } from "react"
import { useReducedMotion } from "motion/react"
import { ReactShaderToy } from "../livekit/react-shader-toy"
const shader=`void mainImage(out vec4 c,in vec2 p){
 vec2 uv=2.*(p-.5*iResolution.xy)/iResolution.y;
 float r=length(uv);
 float a=atan(uv.y,uv.x);
 float edge=.84+.06*sin(3.*a+iTime*2.)+.04*cos(5.*a-iTime);
 float v=.58+.30*cos(11.*r+2.*sin(a*2.+iTime)+iTime);
 c=vec4(mix(vec3(.015,.23,.27),vec3(.39,.91,.77),v),1.-smoothstep(edge-.025,edge,r));
}`
export function Orb({className,agentState,manualInput=0,manualOutput=0}:{className?:string;agentState?:string|null;manualInput?:number;manualOutput?:number;volumeMode?:string;seed?:number}){
 const reduced=useReducedMotion()
 const [failed,fail]=useState(false)
 return <div className={className} style={{width:"100%",height:"100%",borderRadius:"50%",background:"radial-gradient(circle at 35% 35%,#8de6ca,#086363 74%)",transform:"scale("+(.88+.12*Math.max(manualInput,manualOutput))+")"}}>
 {!reduced&&!failed&&agentState&&!className&&<ReactShaderToy fs={shader} onError={()=>fail(true)} style={{width:"100%",height:"100%",borderRadius:"50%"}}/>}
 </div>
}

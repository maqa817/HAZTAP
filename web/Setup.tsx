import {useState} from "react"
import {firebaseAuth,authErrorMessage} from "./cloud"
export function Setup(){
 const [err,setErr]=useState(""),[busy,wait]=useState(false)
 const [code,setCode]=useState(()=>location.hash.slice(1))
 return <main className="shell" style={{maxWidth:520,margin:"8vh auto"}}>
 <section className="panel"><strong>HAZTAP · Təqdimat rejimi</strong>
 <h1>Admin hesabı yarat</h1>
 <p>Yeni e-poçt və şifrə seç. Bu e-poçt artıq Firebase-də varsa, həmin hesabın şifrəsini yaz.</p>
 <form style={{display:"grid",gap:16}} onSubmit={async e=>{
 e.preventDefault();if(busy||!firebaseAuth)return
 wait(true);setErr("")
 const form=new FormData(e.currentTarget),email=String(form.get("email")).trim(),password=String(form.get("password"))
 try{
 const request=async(token?:string)=>{
 const r=await fetch("/api/claim-owner",{method:"POST",headers:{"Content-Type":"application/json",...(token?{Authorization:"Bearer "+token}:{})},body:JSON.stringify({code})})
 if(!r.ok)throw Error((await r.json()).error||"Bağlantı alınmadı.")
 }
 await request()
 const {createUserWithEmailAndPassword,signInWithEmailAndPassword}=await import("@firebase/auth")
 let user
 try{user=(await signInWithEmailAndPassword(firebaseAuth,email,password)).user}
 catch(e:any){if(!["auth/invalid-credential","auth/user-not-found","auth/wrong-password"].includes(e.code))throw e
 user=(await createUserWithEmailAndPassword(firebaseAuth,email,password)).user}
 await request(await user.getIdToken())
 location.replace("/admin")
 }catch(e:any){setErr(e.code?authErrorMessage(e):e.message);wait(false)}
 }}>
 <label>Birdəfəlik kod<input required autoComplete="off" type="password" value={code} onChange={e=>setCode(e.target.value.trim())}/></label>
 <label>E-poçt<input name="email" required type="email" autoComplete="username"/></label>
 <label>Şifrə<input name="password" required type="password" autoComplete="new-password"/></label>
 <button className="button blue" disabled={busy}>{busy?"Gözlə…":"Admin hesabını aktivləşdir"}</button>
 {err&&<p role="alert">{err}</p>}
 </form></section></main>
}

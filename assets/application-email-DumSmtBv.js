import{it as e}from"./reactivity.esm-bundler-B_cR9mYF.js";import{A as t,u as n}from"./runtime-core.esm-bundler-CC3YraRa.js";import{hn as r}from"./index-CuQJKjnY.js";var i={props:{html:{type:String,default:``}},data(){return{height:320}},computed:{doc(){return`<!doctype html><meta charset="utf-8"><style>body{margin:0;overflow-wrap:anywhere}img{max-width:100%}</style>${this.html}`}},mounted(){this.ro=new ResizeObserver(()=>this.fit()),this.ro.observe(this.$refs.f)},beforeUnmount(){this.ro?.disconnect()},methods:{fit(){let e=this.$refs.f?.contentDocument?.body;e?.scrollHeight&&(this.height=e.scrollHeight)}}},a=[`srcdoc`];function o(r,i,o,s,c,l){return t(),n(`iframe`,{ref:`f`,class:`mp`,title:`Email preview`,sandbox:`allow-same-origin`,srcdoc:l.doc,style:e({height:c.height+`px`}),onLoad:i[0]||=(...e)=>l.fit&&l.fit(...e)},null,44,a)}var s=r(i,[[`render`,o],[`__scopeId`,`data-v-e29e2e7a`]]),c={subject:`Your application to Widebed`,body:`Dear {name},

Thank you for applying for the {position} role at Widebed, and for the time you took to apply.

After careful consideration, we will not be taking your application further at this time.

We wish you all the best.

Yours sincerely,
Widebed HR Team`},l={subject:150,body:3e3},u=[[`{name}`,`the applicant's name`],[`{position}`,`the position they applied for`]],d={badge:`JOB OFFER`,title:`Your Offer from Widebed`,subject:`Your offer from Widebed`,body:`Dear {name},

We are pleased to offer you the {position} role at Widebed. Your offer letter is attached.

Please reply by {replyBy}.

Yours sincerely,
Widebed HR Team`},f={badge:30,title:80},p=[...u,[`{startDate}`,`the start date`],[`{replyBy}`,`the date to reply by`]],m=e=>String(e??``).replace(/[\r\n\t]+/g,` `).trim().slice(0,120);function h(e,t={}){return String(e??``).replace(/\{name\}/gi,()=>m(t.name)||`Applicant`).replace(/\{position\}/gi,()=>m(t.position)||`advertised`)}var g=(e,t)=>({subject:h(e?.subject||c.subject,t).replace(/[\r\n]+/g,` `).slice(0,l.subject),text:h(e?.body||c.body,t).slice(0,l.body)}),_=e=>/^\d{4}-\d{2}-\d{2}$/.test(String(e||``))?D(new Date(`${e}T12:00:00+08:00`)):`-`;function v(e,t,n={}){let r=(e,r)=>h(e,t).replace(/\{startDate\}/gi,()=>_(n.startDate)).replace(/\{replyBy\}/gi,()=>_(n.replyBy)).slice(0,r);return{badge:r(e?.badge||d.badge,f.badge),title:r(e?.title||d.title,f.title),subject:r(e?.subject||d.subject,l.subject).replace(/[\r\n]+/g,` `),text:r(e?.body||d.body,l.body)}}var y=4e5;function b(e){let t=/^data:(image\/(?:jpeg|png));base64,([A-Za-z0-9+/=]+)$/.exec(String(e||``));return t&&String(e).length<=4e5?{type:t[1],data:t[2]}:null}var x=e=>e.replace(/&/g,`&amp;`).replace(/</g,`&lt;`).replace(/>/g,`&gt;`).replace(/"/g,`&quot;`),S=2e4,C=[[`{message}`,`HR's message (required)`],[`{name}`,`the applicant's name`],[`{position}`,`the position`],[`{appliedOn}`,`the date they applied`],[`{signatureCard}`,`the signature card picture`],[`{badge}`,`the small label in the header`],[`{title}`,`the header title`],[`{details}`,`the table rows (position and dates)`]],w=`<div style="background:#f1f4f9;padding:24px 12px;font-family:Arial,Helvetica,sans-serif;color:#1c2430">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #e3e8f0;border-top:6px solid #e8714f;border-collapse:separate;border-radius:10px;overflow:hidden">
  <tr><td style="padding:22px 30px;border-bottom:1px solid #e8ecf2">
    <table role="presentation" cellpadding="0" cellspacing="0"><tr>
      <td style="padding-right:13px"><img src="https://widebed-pms.vercel.app/logo-mark.png" alt="" width="48" height="48" style="display:block;border:0"></td>
      <td><div style="color:#c65536;font-size:20px;font-weight:bold;letter-spacing:6px;line-height:1.2">WIDEBED</div>
        <div style="color:#66707e;font-size:11px;letter-spacing:1px">HAPPY HOME AWAY FROM HOME</div></td>
    </tr></table>
  </td></tr>
  <tr><td style="padding:22px 30px;background:#fdf4f0;border-bottom:1px solid #f3d9d0">
    <span style="display:inline-block;background:#b23f1d;color:#ffffff;border-radius:99px;font-size:11px;font-weight:bold;letter-spacing:1px;padding:4px 12px">{badge}</span>
    <div style="font-size:22px;font-weight:bold;margin-top:12px">{title}</div>
    <div style="font-size:14px;color:#56606f;margin-top:4px">{position}</div>
  </td></tr>
  <tr><td style="padding:28px 30px;font-size:14px;line-height:1.6">
    {message}
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;border-top:1px solid #e5e9f0;margin-top:22px;font-size:14px">
      {details}
    </table>
    {signatureCard}
  </td></tr>
  <tr><td align="center" style="background:#f9fafc;border-top:1px solid #e5e9f0;padding:18px;font-size:12px;color:#66707e">Widebed &middot; hr@widebed.com</td></tr>
</table>
</div>`;function T(e){let t=String(e||``);return/\{message\}/i.test(t)?t.length>2e4?`The design is too long (${S} characters at most).`:``:`The design needs {message}, where the message goes.`}var E=e=>e&&!T(e)?e:w,D=e=>{let t=e?.toDate?e.toDate():e;return t instanceof Date&&!Number.isNaN(t.getTime())?t.toLocaleDateString(`en-GB`,{day:`numeric`,month:`long`,year:`numeric`,timeZone:`Asia/Kuala_Lumpur`}):`-`},O=([e,t],n)=>`<tr><td${n?``:` width="120"`} style="padding:10px 0;border-bottom:1px solid #e5e9f0;color:#6b7484">${e}</td><td style="padding:10px 0;border-bottom:1px solid #e5e9f0">${t}</td></tr>`;function k(e,{design:t,who:n={},withCard:r=!1,offer:i=null}={}){let a=x(m(n.position)||`-`),o=[[`Position`,a],...i?[[`Start date`,_(i.startDate)],[`Reply by`,_(i.replyBy)]]:[[`Applied on`,D(n.receivedAt)]]],s={message:String(e).split(/\n{2,}/).map(e=>`<p style="margin:0 0 16px">${x(e).replace(/\n/g,`<br>`)}</p>`).join(``),name:x(m(n.name)||`Applicant`),position:a,badge:x(i?m(i.badge)||d.badge:`APPLICATION UPDATE`),title:x(i?m(i.title)||d.title:`Your Job Application`),details:o.map(O).join(``),appliedon:D(n.receivedAt),signaturecard:r?`<img src="cid:card" alt="Widebed HR contact card" width="480" style="display:block;width:100%;max-width:480px;height:auto;margin-top:24px;border:0">`:``};return E(t).replace(/\{(message|name|position|appliedOn|signatureCard|badge|title|details)\}/gi,(e,t)=>s[t.toLowerCase()])}var A=e=>/^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(String(e||``).trim());export{A as _,l as a,u as c,T as d,k as f,b as g,g as h,C as i,y as l,v as m,c as n,f as o,_ as p,S as r,p as s,d as t,w as u,s as v};
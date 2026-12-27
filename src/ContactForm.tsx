import {useState, type FormEvent} from 'react';
import {ArrowUpRight, Check} from 'lucide-react';

export default function ContactForm(){
  const [state,setState]=useState<'idle'|'sending'|'sent'|'error'>('idle');
  const pending=state==='sending';

  async function submit(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    if(pending)return;
    const form=event.currentTarget;
    const data=new FormData(form);
    setState('sending');
    try{
      const response=await fetch(form.action,{
        method:'POST',body:data,headers:{Accept:'application/json'},
        signal:AbortSignal.timeout(20000)
      });
      if(!response.ok){setState('error');return}
      form.reset();
      setState('sent');
    }catch{
      setState('error');
    }
  }

  return <form className="contact-form" aria-label="Send a message" action="https://formspree.io/f/mnpazdyn" method="post"
    onSubmit={submit} onInput={e=>{
      const field=e.target as HTMLInputElement|HTMLTextAreaElement;
      field.setCustomValidity(field.value && !field.value.trim()?'Please enter more than spaces.':'');
      if(!pending)setState('idle');
    }}>
    <label>Your name
      <input name="name" enterKeyHint="next" autoComplete="name" required maxLength={100} readOnly={pending} placeholder="Full name"/>
    </label>
    <label>Email address
      <input name="email" enterKeyHint="next" inputMode="email" type="email" autoComplete="email" required maxLength={254} readOnly={pending} placeholder="you@example.com"/>
    </label>
    <label>Message
      <textarea name="message" required rows={4} maxLength={5000} readOnly={pending} placeholder="Tell me about your project or ask a question…"/>
    </label>
    <button type="submit" disabled={pending}>
      {pending?'Sending…':state==='sent'?'Message sent':'Send message'}
      {state==='sent'?<Check size={19}/>:<ArrowUpRight size={19}/>}
    </button>
    <div role="status">{state==='sent'?'Thanks for reaching out!':state==='error'?'I couldn’t confirm delivery. Please try again or email me directly.':''}</div>
  </form>
}


"use client";
import { useEffect, useRef, useState } from "react";
import styles from "./chat-panel.module.css";

export type ChatMessage = { id: string; userId: string; name: string; text: string; kind: "text" | "sticker"; at: string };
const EMOJI = ["😀","😂","😎","🤔","😱","👏","🔥","❤️"];
const STICKERS = ["GG! 🎮","Hay lắm! 👏","Cố lên! 💪","Ôi không! 😱","Đến lượt bạn ⏳","Chúc may mắn! 🍀"];

export function ChatPanel({ messages, userId, disabled, onSend, footer }: { messages: ChatMessage[]; userId: string; disabled?: boolean; onSend: (text: string, kind: "text" | "sticker") => Promise<void>; footer?: React.ReactNode }) {
  const [text,setText]=useState(""),[open,setOpen]=useState(false),[sending,setSending]=useState(false); const end=useRef<HTMLDivElement>(null);
  // Không được return kết quả scrollIntoView: Chrome/Edge mới trả về Promise → React coi là hàm dọn dẹp → "destroy is not a function"
  useEffect(()=>{end.current?.scrollIntoView({behavior:"smooth",block:"nearest"});},[messages.length]);
  const send=async(value=text,kind:"text"|"sticker"="text")=>{const clean=value.trim();if(!clean||sending)return;setSending(true);try{await onSend(clean,kind);if(kind==="text")setText("");setOpen(false);}finally{setSending(false);}};
  return <aside className={styles.chat}><header><b>CHAT TRẬN ĐẤU</b><span>{messages.length} tin nhắn</span></header><div className={styles.messages}>{messages.length===0&&<p className={styles.empty}>Hãy gửi lời chào tới đối thủ 👋</p>}{messages.map(message=><div key={message.id} className={`${styles.message} ${message.userId===userId?styles.mine:""} ${message.kind==="sticker"?styles.sticker:""}`}><small>{message.userId===userId?"Bạn":message.name}</small><p>{message.text}</p></div>)}<div ref={end}/></div><div className={styles.quick}>{EMOJI.map(item=><button key={item} title={`Gửi ${item}`} disabled={disabled||sending} onClick={()=>void send(item)}>{item}</button>)}<button type="button" title="Sticker" aria-expanded={open} className={open?styles.active:""} disabled={disabled||sending} onClick={()=>setOpen(value=>!value)}>✨</button></div>{open&&<div className={styles.stickers}>{STICKERS.map(item=><button key={item} disabled={disabled||sending} onClick={()=>void send(item,"sticker")}>{item}</button>)}</div>}<form onSubmit={event=>{event.preventDefault();void send();}}><input aria-label="Tin nhắn" maxLength={200} disabled={disabled} value={text} onChange={event=>setText(event.target.value)} placeholder="Nhập tin nhắn..."/><button disabled={disabled||sending||!text.trim()}>GỬI</button></form>{footer&&<div className={styles.footer}>{footer}</div>}</aside>;
}

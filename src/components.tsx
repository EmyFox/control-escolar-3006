import { type ReactNode, type ReactElement, useEffect, useId, Children, isValidElement, cloneElement } from 'react';
import { X, LoaderCircle, MessageCircle } from 'lucide-react';
import { Modal as RAModal, ModalOverlay, Dialog, DialogTrigger, Button as RAButton } from 'react-aria-components';
import { waUrl, openExternal } from './storage';
// Modal accesible con react-aria-components: foco atrapado, Escape, lector de
// pantalla y cierre con la X. Mantiene las clases CSS existentes.
export function Modal({title,children,onClose,wide=false}:{title:string;children:ReactNode;onClose:()=>void;wide?:boolean}){
 return <ModalOverlay isDismissable isOpen onOpenChange={o=>{if(!o)onClose();}} className="ra-overlay">
  <RAModal className={wide?'modal wide':'modal'}>
   <Dialog role="dialog" aria-label={title}>
    <div className="modal-heading"><h2>{title}</h2><RAButton slot="close" className="icon-button" aria-label="Cerrar" onPress={onClose}><X size={24}/></RAButton></div>
    {children}
   </Dialog>
  </RAModal>
 </ModalOverlay>;
}
export function Field({label,children,hint}:{label:string;children:ReactNode;hint?:string}){
 const id=useId();let bound=false;
 const bind=(nodes:ReactNode):ReactNode=>Children.map(nodes,node=>{
  if(!isValidElement(node))return node;
  const el=node as ReactElement<{children?:ReactNode;id?:string;'aria-describedby'?:string}>;
  if(!bound&&['input','select','textarea'].includes(String(el.type))){bound=true;return cloneElement(el,{id,'aria-describedby':hint?id+'-hint':undefined});}
  return el.props.children?cloneElement(el,{children:bind(el.props.children)}):el;
 });
 return <div className="field"><label htmlFor={id}>{label}</label>{bind(children)}{hint&&<small id={id+'-hint'}>{hint}</small>}</div>;
}
export function Empty({title,text,children}:{title:string;text:string;children?:ReactNode}){return <div className="empty"><div className="empty-mark">＋</div><h3>{title}</h3><p>{text}</p>{children}</div>;}
export function Busy(){return <div className="working" role="status"><LoaderCircle className="spin" size={17}/> Procesando…</div>;}
// Botón pequeño de WhatsApp. Solo abre el chat: no toca Excel ni respaldos.
export function WaButton({phone,name,run}:{phone:string;name:string;run:(fn:()=>Promise<void>)=>Promise<void>}){const link=waUrl(phone,name);if(!link)return null;return <button className="icon-button wa" aria-label={`WhatsApp a ${name}`} title={`WhatsApp a ${name}`} onClick={()=>run(()=>openExternal(link))}><MessageCircle size={22}/></button>;}

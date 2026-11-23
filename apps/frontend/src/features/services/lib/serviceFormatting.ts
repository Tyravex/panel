export function serviceDate(value:string,language='en',timeOnly=false){
 const date=new Date(value);if(!Number.isFinite(date.getTime()))return value||'—';
 const options:Intl.DateTimeFormatOptions=timeOnly?{hour:'2-digit',minute:'2-digit',second:'2-digit'}:{dateStyle:'short',timeStyle:'medium'};
 try{return new Intl.DateTimeFormat(language,options).format(date);}catch{return new Intl.DateTimeFormat('en',options).format(date);}
}
export function serviceNumber(value:number,language='en',digits=0){
 const options={minimumFractionDigits:digits,maximumFractionDigits:digits};try{return new Intl.NumberFormat(language,options).format(value);}catch{return new Intl.NumberFormat('en',options).format(value);}
}

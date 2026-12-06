/** Períodos financeiros no fuso local do navegador e exportação CSV sem fórmulas executáveis. */
export function currentFinancialMonth(now=new Date()){
 return [now.getFullYear(),String(now.getMonth()+1).padStart(2,"0")].join("-");
}
export function financialMonthBounds(period){
 if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(period)||Number(period.slice(0,4))<1900||Number(period.slice(0,4))>9998)throw new Error("Selecione um mês válido.");
 const [year,month]=period.split("-").map(Number);
 const start=new Date(year,month-1,1),end=new Date(year,month,1);
 return {start,end,startIso:start.toISOString(),endIso:end.toISOString()};
}
export function centsDifference(a,b){return (Math.round(a*100)-Math.round(b*100))/100;}
/** Texto externo fica entre aspas; neutraliza células que poderiam virar fórmulas. */
export function financeCsv(rows){
 const cell=value=>{
  if(typeof value==="number"){if(!Number.isFinite(value))throw new Error("Valor inválido na exportação.");return String(value).replace(".",",");}
  let text=String(value??"");
  if(/^[\s\uFEFF]*[=+\-@]|^[\t\r\n]/.test(text))text="'"+text;
  return '"'+text.replaceAll('"','""')+'"';
 };
 return "\uFEFF"+rows.map(row=>row.map(cell).join(";")).join("\r\n");
}
export function downloadFinanceCsv(filename,rows){
 const url=URL.createObjectURL(new Blob([financeCsv(rows)],{type:"text/csv;charset=utf-8"}));
 const link=document.createElement("a");
 link.href=url;link.download=filename;document.body.append(link);
 try{link.click();}finally{link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);}
}

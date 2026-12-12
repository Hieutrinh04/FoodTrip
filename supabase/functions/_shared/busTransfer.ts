/** Stored server policy only; never infer a discount from client input. */
export function busTransferBalance(fare:number,transfer:number|null|undefined,receipts:{amount:number}[]|number){
  const totalAmount=Number(transfer??fare)
  if(!Number.isSafeInteger(totalAmount)||totalAmount<=0||totalAmount>fare)throw new Error('invalid-bus-payment-total')
  const receivedAmount=typeof receipts==='number'?receipts:receipts.reduce((sum,r)=>sum+Number(r.amount),0)
  return {totalAmount,receivedAmount,amount:Math.max(0,totalAmount-receivedAmount),catalogueAmount:Number(fare),demoTransfer:transfer!=null}
}

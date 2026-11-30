/** Carteira privada: servidor deriva a identidade, revalida ofertas e retorna descontos registrados. */
export async function fetchCouponWallet({client}={}){
 if(typeof client?.rpc!=="function")throw new TypeError("Conexão indisponível.");
 const {data,error}=await client.rpc("get_my_customer_coupon_wallet");
 if(["PGRST202","42883"].includes(error?.code))throw new Error("A carteira de cupons ainda está sendo ativada neste ambiente.");
 if(error||!Array.isArray(data?.offers)||!Array.isArray(data?.history))throw new Error("Não foi possível consultar sua carteira. Tente novamente.");
 return {offers:data.offers,history:data.history};
}

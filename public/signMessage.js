// signMessage.js
export const signMessage = async (provider, address) => {
  if (!provider) throw new Error("No provider available");

  const message = "Hello from AppKit!"; // 👈 This is what MetaMask will show

  const signature = await provider.request({
    method: "personal_sign",
    params: [message, address],
  });

  console.log("✅ Signature:", signature);
  return signature;
};

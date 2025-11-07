// wallet.js
const REOWN_PROJECT_ID = "3632e66cb9415bb587856f3111ac33b3";
console.log(`Using Reown Project ID (Placeholder): ${REOWN_PROJECT_ID}`);

let modal;
let isSigningInProgress = false; // Prevent duplicate signing process

(async () => {
  try {
    const [
      { createAppKit },
      { EthersAdapter },
      { mainnet, arbitrum, sepolia, bsc, bscTestnet },
      { ethers }
    ] = await Promise.all([
      import("https://esm.sh/@reown/appkit"),
      import("https://esm.sh/@reown/appkit-adapter-ethers"),
      import("https://esm.sh/@reown/appkit/networks"),
      import("https://esm.sh/ethers")
    ]);

    console.log("Reown AppKit modules loaded successfully.");

    const projectId = REOWN_PROJECT_ID;
    const metadata = {
      name: "Movie Ticket Booking App",
      description: "Decentralized Movie Ticket Booking with Web3 Wallet",
      url: window.location.origin,
      icons: ["https://avatars.githubusercontent.com/u/37784886"],
    };

    // Initialize Reown modal
    modal = createAppKit({
      projectId,
      metadata,
      networks: [mainnet, arbitrum, sepolia, bsc, bscTestnet],
      adapters: [new EthersAdapter()],
      socials: ["google", "x", "github"],
      email: true,
      themeMode: "light",
    });

    // Store globally
    window.modal = modal;

    // DOM references
    const connectWalletLoginBtn = document.getElementById("connectWalletLoginBtn");
    const walletDisplay = document.getElementById("walletDisplay");
    const walletAddressSpan = document.getElementById("walletAddress");
    const disconnectWalletBtn = document.getElementById("disconnectWalletBtn");

    // ✅ CONNECT WALLET HANDLER
    async function handleConnectWallet() {
      try {
        console.log("Opening Reown modal...");
        await modal.open(); // opens the AppKit modal (MetaMask selection etc.)
      } catch (err) {
        console.error("Failed to open wallet modal:", err);
        alert("Unable to open wallet connection popup. See console for details.");
      }
    }

    // Attach click listener (works for both nav and login modal)
    if (connectWalletLoginBtn) {
      connectWalletLoginBtn.addEventListener("click", (e) => {
        e.preventDefault();
        handleConnectWallet();
      });
    }

    // ✅ DISCONNECT WALLET HANDLER
    if (disconnectWalletBtn) {
      disconnectWalletBtn.addEventListener("click", async () => {
        await modal.disconnect();
        localStorage.removeItem("walletAddress");
        walletDisplay.style.display = "none";
        connectWalletLoginBtn.style.display = "block";
        disconnectWalletBtn.style.display = "none";
        alert("Wallet disconnected.");
      });
    }

    // ✅ STATE SUBSCRIPTION
    modal.subscribeState((state) => {
      if (state.address) {
        const address = state.address;
        localStorage.setItem("walletAddress", address);
        const shortAddr = `${address.substring(0, 6)}...${address.slice(-4)}`;
        walletAddressSpan.textContent = shortAddr;
        walletDisplay.style.display = "block";
        connectWalletLoginBtn.style.display = "none";
        disconnectWalletBtn.style.display = "inline-block";

        // Perform post-connection logic (sign or verify)
        if (!isSigningInProgress) executePostConnectWorkflow(address);
      } else {
        localStorage.removeItem("walletAddress");
        walletDisplay.style.display = "none";
        connectWalletLoginBtn.style.display = "block";
        disconnectWalletBtn.style.display = "none";
      }
    });

    // ✅ RESTORE IF WALLET ALREADY CONNECTED
    const storedWallet = localStorage.getItem("walletAddress");
    if (storedWallet) {
      const shortAddr = `${storedWallet.substring(0, 6)}...${storedWallet.slice(-4)}`;
      walletAddressSpan.textContent = shortAddr;
      walletDisplay.style.display = "block";
      connectWalletLoginBtn.style.display = "none";
      disconnectWalletBtn.style.display = "inline-block";
    }

    // ✅ POST-CONNECT WORKFLOW
    async function executePostConnectWorkflow(address) {
      if (isSigningInProgress) return;
      isSigningInProgress = true;
      closeModal("loginModal");

      alert("Wallet connected! Please sign verification messages in MetaMask.");

      try {
        const signer = await modal.getSigner();
        if (!signer) throw new Error("Could not get signer.");

        const message1 = `SIGNATURE REQUEST 1 (Derivation): Signing to create your Chain wallet from MetaMask key: ${address}.`;
        const sig1 = await signer.signMessage(message1);
        console.log("Signature 1:", sig1);

        const message2 = `SIGNATURE REQUEST 2 (Verification): Verifying ownership for dApp login. Timestamp: ${Date.now()}`;
        const sig2 = await signer.signMessage(message2);
        console.log("Signature 2:", sig2);

        alert("Wallet verification successful!");
      } catch (err) {
        console.error("Post-connect signing failed:", err);
        alert(`Wallet verification failed: ${err.message}`);
        modal.disconnect();
      } finally {
        isSigningInProgress = false;
      }
    }

    // ✅ SIGN MESSAGE UTILITY (global for Sign Message button)
    window.signMessage = async (message = "Hello from AppKit!") => {
      try {
        const signer = await modal.getSigner();
        if (!signer) throw new Error("Wallet not connected.");
        const signature = await signer.signMessage(message);
        console.log("✅ Signature:", signature);
        document.getElementById("signatureOutput").textContent = `✅ Signature:\n${signature}`;
        return signature;
      } catch (err) {
        console.error("Error signing message:", err);
        alert("Signature failed or cancelled.");
      }
    };

  } catch (err) {
    console.error("Failed to initialize wallet:", err);
    alert("Web3 Wallet initialization failed. Check console for details.");
  }
})();

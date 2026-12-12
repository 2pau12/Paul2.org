# Use your Windows PC with Thaleon

The standalone preview is owner-only. Every verified Messenger user can open Thaleon, tap its name and turn on **Use Qwen3 8B when available**. Before a first send without a saved choice, Messenger offers Qwen3 as the primary option alongside Basic. Nothing is sent until the user chooses. Existing choices persist per account on each device. A model request can send the question, up to six recent Thaleon messages and reference notes to Paul2’s PC. The PC must be awake and online with Ollama running and WireGuard active. Both windows can close. Keep user prompts private and avoid request logging.

## 1. Prepare Windows

Install [Ollama for Windows](https://ollama.com/download/windows). Open a new PowerShell window and run

    ollama pull qwen3:8b
    ollama run qwen3:8b "Explain the phases of the moon in two sentences."
    ollama ps

Check that the model answers and look for GPU usage under PROCESSOR. Leave Ollama running in the background. Make sure it starts at sign-in if you want automatic recovery after a reboot.

## 2. Connect the two machines with WireGuard

Use [WireGuard for Windows](https://www.wireguard.com/install/). Select the arrow beside Add Tunnel, then Add empty tunnel. Name it Thaleon. Keep the generated PrivateKey line on this PC. Copy only the Public key field to the server when prompted. Never share a private key or an editor screenshot.

These steps assume 10.77.38.1 and 10.77.38.2 are unused on both machines and UDP 51820 is available on the server. Use the Hetzner console as root. Install the tools

    apt-get update && apt-get install -y wireguard-tools

Create a new server configuration once. This block refuses to replace an existing configuration and displays only the server public key.

    (
      set -eu
      umask 077
      install -d -m 700 /etc/wireguard
      config=/etc/wireguard/wg-thaleon.conf
      test ! -e "$config" || { echo "Configuration exists. Stop here."; exit 1; }
      read -r -p "Paste the Windows PUBLIC key: " peer
      [[ "$peer" =~ ^[A-Za-z0-9+/]{43}=$ ]] || exit 1
      key=$(wg genkey)
      printf '[Interface]\nAddress = 10.77.38.1/32\nListenPort = 51820\nPrivateKey = %s\n\n[Peer]\nPublicKey = %s\nAllowedIPs = 10.77.38.2/32\n' "$key" "$peer" > "$config"
      ufw allow 51820/udp
      systemctl enable --now wg-quick@wg-thaleon
      wg show wg-thaleon public-key
    )

If a Hetzner Cloud Firewall is attached, allow inbound UDP 51820 there as well. Keep TCP 11434 and 11435 closed to the internet. No home router changes are needed.

In Windows append the following **below** the existing PrivateKey line. Replace SERVER_PUBLIC_KEY with the output from the server. Check that api.paul2.org still points directly to your Hetzner server.

    Address = 10.77.38.2/32

    [Peer]
    PublicKey = SERVER_PUBLIC_KEY
    Endpoint = api.paul2.org:51820
    AllowedIPs = 10.77.38.1/32
    PersistentKeepalive = 25

Save and activate. Check for a recent handshake using wg show wg-thaleon on Hetzner. Only this one peer address should go through the tunnel. See [WireGuard Quick Start](https://www.wireguard.com/quickstart/).

Leave Ollama on localhost. In Windows PowerShell as Administrator run once with the tunnel active

    netsh interface portproxy add v4tov4 listenaddress=10.77.38.2 listenport=11435 connectaddress=127.0.0.1 connectport=11434
    New-NetFirewallRule -Name ThaleonWG -DisplayName "Thaleon from Hetzner" -Direction Inbound -Action Allow -Protocol TCP -InterfaceAlias Thaleon -LocalAddress 10.77.38.2 -LocalPort 11435 -RemoteAddress 10.77.38.1

This gives the trusted server access to the whole Ollama API via the private tunnel. Keep the Windows firewall enabled. Confirm the tunnel and Ollama come back after Windows sign-in.

## 3. Enable after publishing

Wait about ten minutes after merging, run p2update in the Hetzner console as root and check for PAUL2 UPDATE OK. Keep the existing basic model enabled. Do not change P2AI_LLM_URL. Confirm the local model is ready

    curl -fsS http://127.0.0.1:8096/health

Check that the output includes qwen3:8b before continuing

    curl --interface wg-thaleon --max-time 5 -fsS http://10.77.38.2:11435/api/tags

Run the following on Hetzner

    install -d /etc/systemd/system/paul2-ai.service.d
    printf '%s\n' '[Service]' 'Environment=THALEON_PC_IP=10.77.38.2' > /etc/systemd/system/paul2-ai.service.d/thaleon-pc.conf
    systemctl daemon-reload
    systemctl restart paul2-ai.service
    systemctl is-active paul2-ai.service

The separate configuration file survives normal updates.

## 4. Verify automatic switching

In Messenger with the toggle on, check the label on each new answer. **Qwen3 8B · Runs on Paul2’s PC** means the PC answered. Basic means the server model answered. Built-in tool covers direct answers such as menu instructions and calculations. The header shows the preference.

Ask Thaleon to explain how a rainbow forms. Quit Ollama from the Windows tray and repeat the question. Start Ollama and repeat once more. On Hetzner check the route labels

    journalctl -u paul2-ai.service -n 50 --no-pager | grep 'Thaleon model route'

Expect PC, server fallback, then PC. No question text is included in these labels. A direct calculation or greeting won't trigger a model route. Connecting gets 1.5 seconds and the entire PC attempt gets up to 16 seconds. A slow cold start can therefore use the basic model on the first question. The basic model still needs time to answer. An unavailable basic model can still cause an error.

## Disable

On Hetzner remove only this optional setting

    rm -f /etc/systemd/system/paul2-ai.service.d/thaleon-pc.conf
    systemctl daemon-reload
    systemctl restart paul2-ai.service

To retire this dedicated tunnel on Hetzner, run systemctl disable --now wg-quick@wg-thaleon and remove the UDP 51820 rule only if added solely for this tunnel. On Windows run as Administrator and then deactivate Thaleon

    Remove-NetFirewallRule -Name ThaleonWG
    netsh interface portproxy delete v4tov4 listenaddress=10.77.38.2 listenport=11435

## Tests

Extract p2server.tgz in a temporary directory. With PYTHONPATH set to its ai directory run python3 standalone/test_pc.py and python3 standalone/test_ai.py.

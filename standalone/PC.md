# Use your Windows PC with Thaleon

Optional. The default installation keeps using the existing server model. Only the owner on thaleon.paul2.org can use the PC. A model request includes the question, up to six recent messages and any reference notes. Account credentials and microphone recordings stay out of this request. Messenger, arithmetic, dictation and direct lookups keep their existing routes.

## 1. Prepare Windows

Install [Ollama for Windows](https://ollama.com/download/windows). Open a new PowerShell window and run

    ollama pull qwen3:8b
    ollama run qwen3:8b "Explain the phases of the moon in two sentences."
    ollama ps

Check that the model answers and look for GPU usage under PROCESSOR. Leave Ollama running in the background. Make sure it starts at sign-in if you want automatic recovery after a reboot.

## 2. Connect only your two machines

Install [Tailscale for Windows](https://tailscale.com/download/windows) and [Tailscale for Linux](https://tailscale.com/download/linux) on Hetzner. Sign in to the same private network on both devices. On Linux use the normal kernel networking mode with tailscale0. Keep your existing console open during setup.

Tailscale Serve below shares the whole local Ollama API with permitted peers. Use a dedicated private network containing only these two trusted machines, or restrict access to TCP 11435 on the PC to just the Hetzner machine in your [access policy](https://tailscale.com/docs/features/access-control) before proceeding. Check for broader allow rules. Keep Ollama on localhost. Do not enable Funnel, open public ports or configure router port forwarding.

In Windows PowerShell run

    tailscale serve --bg --tcp=11435 tcp://localhost:11434
    tailscale serve status
    tailscale ip -4

Keep the Windows 100.x address for the next step. [Serve documentation](https://tailscale.com/kb/1242/tailscale-serve).

## 3. Enable after publishing

Wait about ten minutes after merging, run p2update in the Hetzner console as root and check for PAUL2 UPDATE OK. Keep the existing basic model enabled. Do not change P2AI_LLM_URL. Confirm the local model is ready

    curl -fsS http://127.0.0.1:8096/health

Use the Windows Tailscale address in place of 100.x.y.z below. Check that the output includes qwen3:8b before continuing

    curl --interface tailscale0 --max-time 5 -fsS http://100.x.y.z:11435/api/tags

Run the following on Hetzner, replacing 100.x.y.z again

    install -d /etc/systemd/system/paul2-ai.service.d
    printf '%s\n' '[Service]' 'Environment=THALEON_PC_IP=100.x.y.z' > /etc/systemd/system/paul2-ai.service.d/thaleon-pc.conf
    systemctl daemon-reload
    systemctl restart paul2-ai.service
    systemctl is-active paul2-ai.service

The separate configuration file survives normal updates.

## 4. Verify automatic switching

Ask Thaleon to explain how a rainbow forms. Quit Ollama from the Windows tray and repeat the question. Start Ollama and repeat once more. On Hetzner check the route labels

    journalctl -u paul2-ai.service -n 50 --no-pager | grep 'Thaleon model route'

Expect PC, server fallback, then PC. No question text is included in these labels. A direct calculation or greeting won't trigger a model route. Connecting gets 1.5 seconds and the entire PC attempt gets up to 16 seconds. A slow cold start can therefore use the basic model on the first question. The basic model still needs time to answer. An unavailable basic model can still cause an error.

## Disable

On Hetzner remove only this optional setting

    rm -f /etc/systemd/system/paul2-ai.service.d/thaleon-pc.conf
    systemctl daemon-reload
    systemctl restart paul2-ai.service

On Windows stop sharing Ollama

    tailscale serve --tcp=11435 off

## Tests

Extract p2server.tgz in a temporary directory. With PYTHONPATH set to its ai directory run python3 standalone/test_pc.py and python3 standalone/test_ai.py.

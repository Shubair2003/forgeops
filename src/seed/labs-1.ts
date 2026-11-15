import type { Difficulty, LabCategory, LabStep, LabTrouble } from "@/db/schema";

export type SeedLab = {
  slug: string;
  title: string;
  category: LabCategory;
  difficulty: Difficulty;
  estMinutes: number;
  summary: string;
  prerequisites: string[];
  objectives: string[];
  tools: string[];
  steps: LabStep[];
  expectedResults: string[];
  validation: { text: string; command?: string }[];
  troubleshooting: LabTrouble[];
  /** Set when the lab creates billable cloud resources. */
  costNote?: string;
  runsLocally?: boolean;
  /** Skill slugs this lab gives practice in. */
  skills: string[];
  /** Lab slugs that should be done first. */
  requires?: string[];
};

export const LABS_PART_1: SeedLab[] = [
  /* ------------------------------- Linux ------------------------------- */
  {
    slug: "linux-users-permissions",
    title: "Users, groups and permissions",
    category: "linux",
    difficulty: "easy",
    estMinutes: 45,
    summary: "Build a shared project directory where a team can collaborate but cannot delete each other's files, then audit a system for risky permissions.",
    prerequisites: ["Docker Desktop (or any Linux machine you can use as root)"],
    objectives: ["Create users and groups", "Apply SGID and the sticky bit and explain what each does", "Find SUID binaries and world-writable directories"],
    tools: ["docker", "bash"],
    steps: [
      { title: "Start a disposable Linux environment", body: "Everything happens inside a throwaway container, so nothing on your machine changes.", commands: ["docker run --rm -it --name perms-lab ubuntu:24.04 bash"] },
      { title: "Create a team", body: "Two developers in a shared group and one outsider.", commands: ["groupadd devs", "useradd -m -s /bin/bash -G devs asha", "useradd -m -s /bin/bash -G devs ravi", "useradd -m -s /bin/bash guest", "id asha; id guest"] },
      {
        title: "Create the shared directory",
        body: "Mode 2770 sets SGID so new files inherit the group. The sticky bit means only a file's owner can delete it.",
        commands: ["mkdir -p /srv/project", "chgrp devs /srv/project", "chmod 2770 /srv/project", "chmod +t /srv/project", "ls -ld /srv/project"],
      },
      {
        title: "Prove the behaviour",
        body: "asha creates a file, ravi tries to delete it, guest tries to look.",
        commands: ["su - asha -c 'touch /srv/project/a.txt && ls -l /srv/project'", "su - ravi -c 'rm -f /srv/project/a.txt'", "su - guest -c 'ls /srv/project'"],
      },
      { title: "See umask at work", body: "umask removes permission bits from newly created files.", commands: ["su - asha -c 'umask; umask 027; touch ~/private.txt; ls -l ~/private.txt'"] },
      {
        title: "Audit for risky permissions",
        body: "SUID binaries run as their owner. World-writable directories without the sticky bit let anyone delete anyone's files.",
        commands: ["find / -xdev -perm -4000 -type f 2>/dev/null", "find / -xdev -type d -perm -0002 ! -perm -1000 2>/dev/null", "stat -c '%A %a %U:%G %n' /usr/bin/passwd /tmp /srv/project"],
      },
      { title: "Clean up", body: "Type `exit`. The container is removed automatically because of --rm." },
    ],
    expectedResults: [
      "`ls -ld /srv/project` shows `drwxrws--T` with group devs",
      "ravi's delete fails with “Operation not permitted”; guest gets “Permission denied”",
      "The file asha created with umask 027 is `-rw-r-----`",
    ],
    validation: [
      { text: "Directory mode is 3770", command: "stat -c '%a' /srv/project" },
      { text: "New files inherit the devs group", command: "stat -c '%G' /srv/project/a.txt" },
      { text: "I can explain SUID, SGID and sticky bit without notes" },
      { text: "I can convert rwxr-x--- to octal and back in my head" },
    ],
    troubleshooting: [
      { problem: "ravi can delete asha's file", fix: "The sticky bit is missing. Run `chmod +t /srv/project` and check for the trailing T or t in `ls -ld`." },
      { problem: "`su - asha` says the account is not available", fix: "The user was created without a shell. Recreate with `-s /bin/bash`." },
    ],
    skills: ["linux-filesystem-permissions"],
  },
  {
    slug: "linux-systemd-service",
    title: "Write and debug a systemd service",
    category: "linux",
    difficulty: "medium",
    estMinutes: 60,
    summary: "Turn a script into a managed service that restarts on failure, then break it and diagnose it with systemctl and journalctl only.",
    prerequisites: ["A Linux VM with systemd: Multipass, VirtualBox, WSL2 with systemd enabled, or a small cloud VM. A plain Docker container will not work because it has no systemd."],
    objectives: ["Write a unit file with a restart policy", "Read unit status and logs", "Diagnose a failing unit from its exit status"],
    tools: ["systemctl", "journalctl", "bash"],
    steps: [
      {
        title: "Create the script",
        body: "A loop that prints a heartbeat. Output goes to the journal automatically.",
        commands: [
          "sudo tee /usr/local/bin/heartbeat.sh >/dev/null <<'EOF'\n#!/usr/bin/env bash\nset -euo pipefail\nwhile true; do echo \"heartbeat $(date -Is)\"; sleep 5; done\nEOF",
          "sudo chmod +x /usr/local/bin/heartbeat.sh",
        ],
      },
      {
        title: "Write the unit file",
        body: "Restart=on-failure brings it back after a crash. It runs as an unprivileged user.",
        commands: [
          "sudo tee /etc/systemd/system/heartbeat.service >/dev/null <<'EOF'\n[Unit]\nDescription=Heartbeat demo service\nAfter=network-online.target\n\n[Service]\nExecStart=/usr/local/bin/heartbeat.sh\nRestart=on-failure\nRestartSec=3\nUser=nobody\n\n[Install]\nWantedBy=multi-user.target\nEOF",
        ],
      },
      { title: "Enable and start", body: "daemon-reload makes systemd read the new file. enable --now starts it and enables it at boot.", commands: ["sudo systemctl daemon-reload", "sudo systemctl enable --now heartbeat", "systemctl status heartbeat --no-pager"] },
      { title: "Read the logs", body: "Follow live, then filter by time and priority.", commands: ["journalctl -u heartbeat -n 20 --no-pager", "journalctl -u heartbeat --since '10 min ago' -p err --no-pager"] },
      { title: "Kill it and watch it recover", body: "SIGKILL is an unclean exit, so the restart policy applies.", commands: ["sudo kill -9 $(systemctl show -p MainPID --value heartbeat)", "sleep 5; systemctl status heartbeat --no-pager | head -12"] },
      {
        title: "Break it on purpose",
        body: "Point ExecStart at a file that does not exist, reload and restart. Diagnose using only status and the journal before you look at the fix.",
        commands: ["sudo sed -i 's#/usr/local/bin/heartbeat.sh#/usr/local/bin/missing.sh#' /etc/systemd/system/heartbeat.service", "sudo systemctl daemon-reload && sudo systemctl restart heartbeat", "systemctl status heartbeat --no-pager", "journalctl -xeu heartbeat --no-pager | tail -20"],
      },
      { title: "Fix and clean up", body: "Restore the path, confirm it runs, then remove everything.", commands: ["sudo sed -i 's#missing.sh#heartbeat.sh#' /etc/systemd/system/heartbeat.service", "sudo systemctl daemon-reload && sudo systemctl restart heartbeat && systemctl is-active heartbeat", "sudo systemctl disable --now heartbeat && sudo rm /etc/systemd/system/heartbeat.service /usr/local/bin/heartbeat.sh && sudo systemctl daemon-reload"] },
    ],
    expectedResults: ["The service shows `active (running)` and is `enabled`", "After `kill -9` it restarts within a few seconds with a new PID", "The broken unit reports `status=203/EXEC`, which means the executable could not be run"],
    validation: [
      { text: "Service is active", command: "systemctl is-active heartbeat" },
      { text: "Service is enabled at boot", command: "systemctl is-enabled heartbeat" },
      { text: "I found the cause of the broken unit from the journal, without reading the unit file first" },
      { text: "I can explain Restart=on-failure vs Restart=always" },
    ],
    troubleshooting: [
      { problem: "Changes to the unit file have no effect", fix: "Run `sudo systemctl daemon-reload` after every edit." },
      { problem: "status=217/USER", fix: "The User= account does not exist on this distribution. Use an existing account or remove the line." },
      { problem: "The unit keeps restarting and then stops with “start request repeated too quickly”", fix: "systemd hit its start limit. Fix the cause, then `sudo systemctl reset-failed heartbeat`." },
    ],
    skills: ["linux-processes-systemd"],
  },
  {
    slug: "linux-slow-server",
    title: "Diagnose a slow server",
    category: "linux",
    difficulty: "hard",
    estMinutes: 75,
    summary: "Create CPU, memory, I/O and disk-full problems on purpose and learn to recognise each one from the standard tools.",
    prerequisites: ["A Linux VM you can break safely (2 vCPU is enough). Memory figures inside a container reflect the host, so use a VM.", "Lab: Write and debug a systemd service"],
    objectives: ["Read load average against core count", "Tell CPU saturation, memory pressure and I/O wait apart", "Find the two hidden causes of “No space left on device”"],
    tools: ["top", "vmstat", "iostat", "free", "df", "lsof", "stress-ng"],
    steps: [
      { title: "Install the tools and take a baseline", body: "Always know what normal looks like first.", commands: ["sudo apt-get update && sudo apt-get install -y stress-ng sysstat lsof", "nproc; uptime; free -h; df -h /; df -i /", "vmstat 1 5"] },
      { title: "CPU saturation", body: "Run more workers than cores. Compare load average with `nproc`. In top press 1 for per-core view and look at `us`.", commands: ["stress-ng --cpu 4 --timeout 120s &", "sleep 30; uptime; top -b -n 1 | head -15", "pidstat 1 5"] },
      { title: "Memory pressure", body: "Watch the `available` column, not `free`. Swap activity shows in vmstat `si`/`so`.", commands: ["stress-ng --vm 1 --vm-bytes 85% --timeout 60s &", "sleep 15; free -h; vmstat 1 5", "sudo dmesg -T | grep -i -E 'out of memory|oom|killed process' | tail -5"] },
      { title: "I/O wait", body: "High `wa` in top with idle CPU means the disk is the bottleneck. iostat shows which device.", commands: ["stress-ng --hdd 2 --timeout 60s &", "sleep 10; iostat -x 1 5", "top -b -n 1 | head -5"] },
      { title: "Disk full, version one: inodes", body: "Thousands of empty files use no space but exhaust inodes on a small filesystem. Compare `df -h` with `df -i`.", commands: ["mkdir -p /tmp/inodes && cd /tmp/inodes && for i in $(seq 1 20000); do : > f$i; done; cd -", "df -h /tmp; df -i /tmp", "rm -rf /tmp/inodes"] },
      { title: "Disk full, version two: deleted but still open", body: "A process holding a deleted file keeps its space allocated. `du` and `df` disagree until the process closes it.", commands: ["dd if=/dev/zero of=/tmp/big.log bs=1M count=300 status=none", "tail -f /tmp/big.log >/dev/null &", "rm /tmp/big.log; df -h /tmp; sudo lsof +L1 | head", "kill %1; df -h /tmp"] },
      { title: "Write your 60-second answer", body: "In the reflection box, write the answer you would give to “a production VM is slow, what do you do?”. Structure it as: scope the impact, check load vs cores, CPU, memory, disk and I/O, network, recent changes, then act." },
    ],
    expectedResults: ["Under CPU stress the 1-minute load average climbs above the core count", "Under memory stress `available` drops sharply and vmstat may show swap activity", "`lsof +L1` lists the deleted file and the space returns when the process is killed"],
    validation: [
      { text: "I can state whether a load of 5.2 on 2 cores is a problem and why" },
      { text: "I can explain `free` vs `available` memory" },
      { text: "I can explain why `df` shows a full disk when `du` does not" },
      { text: "My 60-second answer is written in the reflection" },
    ],
    troubleshooting: [
      { problem: "stress-ng is killed immediately", fix: "The OOM killer chose it. Lower `--vm-bytes` to 60%." },
      { problem: "iostat: command not found", fix: "Install the sysstat package." },
    ],
    skills: ["linux-troubleshooting", "linux-storage", "linux-processes-systemd"],
    requires: ["linux-systemd-service"],
  },
  {
    slug: "linux-log-analysis",
    title: "Log analysis with grep, awk and sed",
    category: "linux",
    difficulty: "easy",
    estMinutes: 45,
    summary: "Generate a realistic access log and answer the questions an on-call engineer gets asked, using only standard text tools.",
    prerequisites: ["A terminal with bash and python3 (macOS, Linux or WSL)"],
    objectives: ["Count and rank with sort and uniq", "Aggregate with awk", "Rewrite text with sed"],
    tools: ["grep", "awk", "sed", "sort", "uniq", "python3"],
    steps: [
      {
        title: "Generate a sample log",
        body: "5,000 requests in the common access-log format with a response time as the last field.",
        commands: [
          "mkdir -p ~/labs/logs && cd ~/labs/logs\npython3 - <<'EOF' > access.log\nimport random, datetime\nrandom.seed(7)\nips=[f\"10.0.{random.randint(0,3)}.{random.randint(1,254)}\" for _ in range(40)]\npaths=[\"/\",\"/api/orders\",\"/api/users\",\"/login\",\"/health\",\"/static/app.js\"]\nt=datetime.datetime(2026,1,15,8,0,0)\nfor i in range(5000):\n    t+=datetime.timedelta(seconds=random.randint(0,6))\n    status=random.choices([200,301,404,500,502,503],[80,4,8,3,3,2])[0]\n    print(f'{random.choice(ips)} - - [{t:%d/%b/%Y:%H:%M:%S} +0000] \"GET {random.choice(paths)} HTTP/1.1\" {status} {random.randint(200,9000)} {random.random()*2:.3f}')\nEOF",
          "wc -l access.log; head -3 access.log",
        ],
      },
      { title: "Who is calling us most?", body: "The classic sort | uniq -c | sort -rn pipeline.", commands: ["awk '{print $1}' access.log | sort | uniq -c | sort -rn | head -10"] },
      { title: "Status code distribution", body: "Field 9 is the status code.", commands: ["awk '{print $9}' access.log | sort | uniq -c | sort -rn", "grep -c ' 404 ' access.log"] },
      { title: "5xx errors per hour", body: "Filter with a regex match on a field, then bucket by hour.", commands: ["awk '$9 ~ /^5/ {split($4,a,\":\"); print a[2]\":00\"}' access.log | sort | uniq -c"] },
      { title: "Slowest endpoints by average response time", body: "awk arrays let you aggregate without a database.", commands: ["awk '{sum[$7]+=$NF; n[$7]++} END {for (p in sum) printf \"%.3f %s\\n\", sum[p]/n[p], p}' access.log | sort -rn"] },
      { title: "Anonymise the log with sed", body: "Mask the last octet before sharing a log outside the team.", commands: ["sed -E 's/^([0-9]+\\.[0-9]+\\.[0-9]+)\\.[0-9]+/\\1.x/' access.log | head -5"] },
      { title: "Your turn", body: "Without looking anything up: find the single IP with the most 5xx responses, and the error rate (5xx ÷ total) as a percentage. Paste your commands into the reflection." },
    ],
    expectedResults: ["A ranked list of client IPs", "A count of 5xx responses for each hour from 08:00 onward", "Per-endpoint average response times, slowest first"],
    validation: [
      { text: "The log has 5,000 lines", command: "wc -l < access.log" },
      { text: "I solved the “your turn” task without searching" },
      { text: "I can explain what `$NF` and `uniq -c` do" },
    ],
    troubleshooting: [
      { problem: "awk prints nothing for the hourly count", fix: "Check the field numbers with `awk '{print $4, $9}' access.log | head -2`. The date is field 4, status is field 9." },
      { problem: "sed -E is not recognised", fix: "Very old sed versions need `-r` instead of `-E`." },
    ],
    skills: ["bash-text-processing", "bash-scripting"],
  },

  /* ----------------------------- Networking ---------------------------- */
  {
    slug: "net-trace-request",
    title: "Trace a request: DNS, TCP, TLS and HTTP",
    category: "networking",
    difficulty: "easy",
    estMinutes: 45,
    summary: "Follow one HTTPS request through every layer and measure how long each stage takes.",
    prerequisites: ["A terminal with dig, curl, openssl and nc"],
    objectives: ["See recursive resolution with dig +trace", "Measure DNS, connect, TLS and first-byte time", "Inspect a certificate chain"],
    tools: ["dig", "curl", "openssl", "nc", "traceroute"],
    steps: [
      { title: "Resolve the name", body: "Short answer first, then watch the resolver walk from the root.", commands: ["dig +short example.com", "dig example.com NS +short", "dig +trace example.com | tail -20"] },
      { title: "Check the port", body: "A successful connect proves routing and firewalls allow the flow.", commands: ["nc -vz example.com 443", "nc -vz -w 3 example.com 81 || echo 'filtered or closed'"] },
      { title: "Read the exchange", body: "curl -v shows the TLS handshake, request headers and response headers.", commands: ["curl -sv https://example.com -o /dev/null 2>&1 | head -40"] },
      {
        title: "Time each stage",
        body: "These timers are how you tell “DNS is slow” from “the backend is slow”.",
        commands: ["curl -s -o /dev/null -w 'dns=%{time_namelookup} connect=%{time_connect} tls=%{time_appconnect} ttfb=%{time_starttransfer} total=%{time_total}\\n' https://example.com"],
      },
      { title: "Inspect the certificate", body: "Subject, issuer and validity dates are what you check when a browser reports a certificate error.", commands: ["openssl s_client -connect example.com:443 -servername example.com </dev/null 2>/dev/null | openssl x509 -noout -subject -issuer -dates"] },
      { title: "See the path", body: "Each hop is a router. Stars mean a hop does not answer probes, not necessarily that it is down.", commands: ["traceroute -m 15 example.com"] },
      { title: "Repeat for a site you use", body: "Run the timing command against three sites and note which stage dominates for each." },
    ],
    expectedResults: ["dig +trace shows root, TLD and authoritative servers in order", "The timing line shows DNS < connect < TLS < TTFB", "Certificate dates and issuer are printed"],
    validation: [
      { text: "I can explain each timer in the curl output" },
      { text: "I can explain “connection refused” vs “connection timed out”" },
      { text: "I can explain what a recursive resolver does that an authoritative server does not" },
    ],
    troubleshooting: [
      { problem: "dig +trace fails on a corporate or hotel network", fix: "Outbound DNS to root servers is blocked. Use a different network or skip that step." },
      { problem: "traceroute shows only stars", fix: "ICMP or UDP probes are filtered. Try `traceroute -T -p 443 example.com` (needs sudo on Linux)." },
    ],
    skills: ["net-dns", "net-http-tls", "net-tcpip-osi", "linux-networking-tools"],
  },
  {
    slug: "net-address-plan",
    title: "Design a hub-and-spoke address plan",
    category: "networking",
    difficulty: "easy",
    estMinutes: 30,
    summary: "Plan non-overlapping address space for a hub and three environments, sized for Azure's reserved addresses and platform subnets.",
    prerequisites: ["The CIDR calculator in the ForgeOps Workbench"],
    objectives: ["Split a range into subnets", "Account for the five addresses Azure reserves in each subnet", "Leave room to grow"],
    tools: ["ForgeOps Workbench: CIDR calculator"],
    steps: [
      { title: "Pick the address space", body: "Use 10.10.0.0/16 for the hub and 10.20.0.0/16, 10.30.0.0/16 and 10.40.0.0/16 for dev, test and prod. Confirm in the calculator's overlap checker that none overlap." },
      { title: "Plan the hub", body: "The hub needs GatewaySubnet (/27 or larger), AzureFirewallSubnet (/26), AzureBastionSubnet (/26) and a shared-services subnet. Carve them from 10.10.0.0/24 and record the ranges." },
      { title: "Plan one spoke", body: "For dev, create web, app, data and private-endpoint subnets. Use the split tool to cut 10.20.0.0/22 into four /24s." },
      { title: "Count usable addresses", body: "For each subnet write down the usable hosts with Azure's reservation applied. A /28 has 16 addresses but only 11 usable in Azure." },
      { title: "Size for AKS", body: "Assume a 50-node AKS cluster with Azure CNI (non-overlay) at 30 pods per node. Work out how many addresses the node subnet needs and pick a prefix. Then note how CNI Overlay changes the answer." },
      { title: "Write the plan down", body: "Paste the final table into the reflection or attach it as evidence. You will reuse it in the Terraform and Azure labs." },
    ],
    expectedResults: ["A table of VNets and subnets with no overlaps", "Usable host counts that account for Azure's five reserved addresses", "A justified prefix for the AKS node subnet"],
    validation: [{ text: "The overlap checker reports no overlaps for all four VNets" }, { text: "I can explain which five addresses Azure reserves in a subnet" }, { text: "The plan is attached as evidence or pasted into the reflection" }],
    troubleshooting: [
      { problem: "Ranges overlap after splitting", fix: "Each subnet must start on a boundary of its own size. A /26 can only start at .0, .64, .128 or .192." },
      { problem: "Not sure how many addresses AKS needs", fix: "With Azure CNI every pod takes a subnet IP: nodes × (max pods + 1), plus headroom for upgrades. With CNI Overlay only nodes do." },
    ],
    skills: ["net-subnetting-cidr"],
  },
  {
    slug: "net-container-debugging",
    title: "Find the broken layer with container networks",
    category: "networking",
    difficulty: "medium",
    estMinutes: 60,
    summary: "Reproduce DNS, port and firewall failures between containers and learn the symptom each one produces.",
    prerequisites: ["Docker Desktop running", "Lab: Trace a request"],
    objectives: ["Tell name-resolution, refused-connection and dropped-packet failures apart", "Explain Docker's embedded DNS on user-defined networks", "Use a toolbox container for diagnosis"],
    tools: ["docker", "dig", "nc", "curl"],
    steps: [
      { title: "Build a small network", body: "A user-defined network gives containers DNS names.", commands: ["docker network create labnet", "docker run -d --name web --network labnet nginx:1.27-alpine", "docker run --rm --network labnet nicolaka/netshoot sh -c 'dig +short web; curl -sI http://web | head -1'"] },
      { title: "Failure 1: name resolution", body: "The same test from the default bridge fails at DNS, before any packet reaches the web server.", commands: ["docker run --rm nicolaka/netshoot sh -c 'dig +short web; curl -sS -m 3 http://web || true'"] },
      { title: "Failure 2: nothing listening", body: "The host answers but the port is closed. The kernel replies with a reset, so the failure is instant.", commands: ["docker run --rm --network labnet nicolaka/netshoot nc -vz -w 3 web 8080 || true"] },
      {
        title: "Failure 3: packets dropped",
        body: "A firewall that silently drops produces a timeout instead of a refusal. That difference is the single most useful clue in network debugging.",
        commands: ["docker run -d --name web2 --network labnet --cap-add NET_ADMIN nginx:1.27-alpine", "docker exec web2 sh -c 'apk add --no-cache iptables >/dev/null && iptables -A INPUT -p tcp --dport 80 -j DROP'", "docker run --rm --network labnet nicolaka/netshoot nc -vz -w 3 web2 80 || true"],
      },
      { title: "Published ports", body: "Publishing maps a host port to a container port. Binding to 127.0.0.1 keeps it off your LAN.", commands: ["docker run -d --name pub -p 127.0.0.1:8088:80 nginx:1.27-alpine", "curl -sI http://127.0.0.1:8088 | head -1", "docker port pub"] },
      { title: "Clean up", body: "Remove everything the lab created.", commands: ["docker rm -f web web2 pub", "docker network rm labnet"] },
    ],
    expectedResults: ["On labnet, `web` resolves and returns HTTP 200", "From the default bridge the name does not resolve", "Port 8080 is refused immediately; web2 port 80 times out after three seconds"],
    validation: [
      { text: "No lab containers are left running", command: "docker ps --filter name=web --filter name=pub --format '{{.Names}}'" },
      { text: "I can say what “refused” vs “timed out” tells me about where the fault is" },
      { text: "I can explain why the default bridge has no name resolution" },
    ],
    troubleshooting: [
      { problem: "Cannot connect to the Docker daemon", fix: "Start Docker Desktop and wait for it to report running." },
      { problem: "Port 8088 is already allocated", fix: "Choose another host port, for example `-p 127.0.0.1:8089:80`." },
    ],
    skills: ["linux-networking-tools", "docker-networking-storage", "net-firewalls"],
    requires: ["net-trace-request"],
  },

  /* -------------------------------- Git -------------------------------- */
  {
    slug: "git-history-surgery",
    title: "Git history surgery",
    category: "git",
    difficulty: "easy",
    estMinutes: 45,
    summary: "Practise every way of undoing work in a scratch repository, including recovering commits you thought were gone.",
    prerequisites: ["git installed"],
    objectives: ["Choose amend, revert or reset correctly", "Recover from a hard reset with reflog", "Move a single commit with cherry-pick"],
    tools: ["git"],
    steps: [
      { title: "Create a scratch repository", body: "Three commits, the last one deliberately bad.", commands: ["mkdir -p ~/labs/git-surgery && cd ~/labs/git-surgery && git init -b main", "echo v1 > app.txt && git add app.txt && git commit -m 'Add app'", "echo v2 >> app.txt && git commit -am 'Update app'", "echo broken >> app.txt && git commit -am 'WIP broken change'", "git log --oneline"] },
      { title: "Amend the last commit", body: "Fixes the message or content of a commit that has not been pushed.", commands: ["git commit --amend -m 'Add experimental change'", "git log --oneline"] },
      { title: "Revert: the safe undo for shared branches", body: "Creates a new commit that reverses the change. History is preserved.", commands: ["git revert HEAD --no-edit", "git log --oneline; cat app.txt"] },
      { title: "Reset: soft, mixed and hard", body: "--soft keeps changes staged, --mixed keeps them in the working tree, --hard discards them.", commands: ["git reset --soft HEAD~1 && git status --short", "git reset --mixed HEAD && git status --short", "git reset --hard HEAD~1 && git log --oneline"] },
      { title: "Recover with reflog", body: "reflog records every position HEAD has been at. Nothing committed is truly lost for about 90 days.", commands: ["git reflog | head -8", "git branch rescue 'HEAD@{2}'", "git log --oneline rescue"] },
      { title: "Stash and cherry-pick", body: "Park uncommitted work, then copy one commit from another branch.", commands: ["echo scratch >> app.txt && git stash && git status --short && git stash pop", "git checkout -- app.txt", "git switch -c feature && echo feature > feature.txt && git add . && git commit -m 'Add feature file'", "git switch main && git cherry-pick feature && git log --oneline"] },
      { title: "Explain it back", body: "In the reflection, write one sentence each for when you would use amend, revert, reset --hard and reflog." },
    ],
    expectedResults: ["A `rescue` branch pointing at a commit that reset --hard removed from main", "main contains the cherry-picked feature commit", "You can state which undo is safe after pushing"],
    validation: [
      { text: "The rescue branch exists", command: "git branch --list rescue" },
      { text: "feature.txt is on main", command: "git ls-files feature.txt" },
      { text: "I can explain revert vs reset to an interviewer" },
    ],
    troubleshooting: [
      { problem: "git commit asks who you are", fix: "Set an identity: `git config user.name 'Your Name'` and `git config user.email you@example.com` inside the scratch repo." },
      { problem: "HEAD@{2} is not the commit you expected", fix: "Read `git reflog` and use the hash of the entry you want instead." },
    ],
    skills: ["git-fundamentals", "git-recovery"],
  },
  {
    slug: "git-conflicts-rebase",
    title: "Merge conflicts and rebase",
    category: "git",
    difficulty: "medium",
    estMinutes: 45,
    summary: "Create the same conflict twice and resolve it once with merge and once with rebase, so you can explain the difference from experience.",
    prerequisites: ["Lab: Git history surgery"],
    objectives: ["Read conflict markers", "Resolve conflicts during merge and during rebase", "Compare the resulting histories"],
    tools: ["git"],
    steps: [
      { title: "Set up diverging branches", body: "Both branches change the same line.", commands: ["mkdir -p ~/labs/git-conflict && cd ~/labs/git-conflict && git init -b main", "printf 'line1\\nline2\\nline3\\n' > file.txt && git add . && git commit -m base", "git switch -c feature && sed -i.bak 's/line2/line2 from feature/' file.txt && rm file.txt.bak && git commit -am 'Feature edit'", "git switch main && sed -i.bak 's/line2/line2 from main/' file.txt && rm file.txt.bak && git commit -am 'Main edit'"] },
      { title: "Merge and hit the conflict", body: "Git stops and marks the conflicting region.", commands: ["git merge feature || true", "git status --short; cat file.txt"] },
      { title: "Resolve the merge", body: "Edit file.txt so line 2 reads the way you want, remove the markers, then stage and commit.", commands: ["printf 'line1\\nline2 from both\\nline3\\n' > file.txt", "git add file.txt && git commit -m 'Merge feature into main'", "git log --oneline --graph --all"] },
      { title: "Rewind and try rebase instead", body: "Undo the merge, then replay the feature commit on top of main.", commands: ["git reset --hard HEAD~1", "git switch feature && git rebase main || true", "git status | head -8"] },
      { title: "Resolve the rebase", body: "Same edit, but you continue the rebase instead of committing a merge.", commands: ["printf 'line1\\nline2 from both\\nline3\\n' > file.txt", "git add file.txt && GIT_EDITOR=true git rebase --continue", "git log --oneline --graph --all"] },
      { title: "Fast-forward main", body: "After a rebase the merge is a fast-forward: no merge commit, linear history.", commands: ["git switch main && git merge --ff-only feature && git log --oneline --graph"] },
    ],
    expectedResults: ["The merge path produces a merge commit with two parents", "The rebase path produces a straight line of commits", "You know the abort commands: `git merge --abort` and `git rebase --abort`"],
    validation: [
      { text: "History on main is linear after the rebase path", command: "git log --oneline --graph | head -5" },
      { text: "I can explain why rebasing a shared branch is dangerous" },
      { text: "I can explain what `<<<<<<<`, `=======` and `>>>>>>>` delimit" },
    ],
    troubleshooting: [
      { problem: "The rebase opens an editor and waits", fix: "Save and close it, or prefix the command with `GIT_EDITOR=true` as shown." },
      { problem: "You are lost mid-rebase", fix: "`git rebase --abort` returns to where you started." },
    ],
    skills: ["git-branching-merging"],
    requires: ["git-history-surgery"],
  },
  {
    slug: "git-pr-workflow",
    title: "Protected main and a pull-request workflow",
    category: "git",
    difficulty: "easy",
    estMinutes: 45,
    summary: "Set up a repository the way a team would: protected main, a pull request with a review-ready description, and a tagged release.",
    prerequisites: ["A GitHub account (free)", "GitHub CLI `gh`, signed in with `gh auth login`"],
    objectives: ["Protect the default branch", "Open and merge a pull request from the CLI", "Cut a tagged release"],
    tools: ["git", "gh"],
    steps: [
      { title: "Create the repository", body: "A public repository so branch protection is available on the free plan.", commands: ["mkdir -p ~/labs/pr-workflow && cd ~/labs/pr-workflow && git init -b main", "echo '# PR workflow lab' > README.md && git add . && git commit -m 'Initial commit'", "gh repo create pr-workflow-lab --public --source=. --push"] },
      { title: "Protect main", body: "In the repository on GitHub open Settings → Rules → Rulesets → New branch ruleset. Target the default branch, require a pull request before merging and block force pushes. Save it as Active." },
      { title: "Confirm direct pushes are rejected", body: "This should fail. That is the point.", commands: ["echo test >> README.md && git commit -am 'Direct change' && git push || echo 'Rejected as expected'", "git reset --hard origin/main"] },
      { title: "Work on a branch and open a PR", body: "A good description says what changed, why, and how it was tested.", commands: ["git switch -c docs/usage", "printf '\\n## Usage\\nRun the script.\\n' >> README.md && git commit -am 'Add usage section'", "git push -u origin docs/usage", "gh pr create --title 'Add usage section' --body 'What: adds a usage section. Why: README had no instructions. Tested: rendered on GitHub.'"] },
      { title: "Merge and tidy up", body: "Squash keeps main to one commit per change.", commands: ["gh pr merge --squash --delete-branch", "git switch main && git pull"] },
      { title: "Tag a release", body: "Annotated tags carry a message and author. Semantic versioning: MAJOR.MINOR.PATCH.", commands: ["git tag -a v0.1.0 -m 'First release' && git push origin v0.1.0", "gh release create v0.1.0 --title 'v0.1.0' --notes 'First release'"] },
    ],
    expectedResults: ["A direct push to main is rejected", "The change reaches main through a squashed pull request", "Release v0.1.0 is visible on GitHub"],
    validation: [
      { text: "The PR is merged", command: "gh pr list --state merged --limit 1" },
      { text: "The tag exists on the remote", command: "git ls-remote --tags origin v0.1.0" },
      { text: "The repository link is attached as evidence" },
    ],
    troubleshooting: [
      { problem: "gh: not logged in", fix: "Run `gh auth login` and choose HTTPS with browser login." },
      { problem: "The direct push succeeded", fix: "The ruleset is not Active or does not target the default branch. Recheck its enforcement status and target." },
      { problem: "gh pr merge refuses because reviews are required", fix: "As the only collaborator you cannot approve your own PR. Set required approvals to 0 for this lab, or allow admin bypass." },
    ],
    skills: ["github-collaboration", "git-fundamentals"],
  },

  /* ------------------------------- Docker ------------------------------ */
  {
    slug: "docker-multistage",
    title: "Shrink an image with a multi-stage build",
    category: "docker",
    difficulty: "medium",
    estMinutes: 60,
    summary: "Build the same small web service two ways and measure the difference in size, layers and attack surface.",
    prerequisites: ["Docker Desktop running"],
    objectives: ["Write a multi-stage Dockerfile", "Run as a non-root user on a minimal base image", "Read image history and size"],
    tools: ["docker"],
    steps: [
      {
        title: "Write the application",
        body: "A tiny HTTP server in Go. You do not need Go installed; the build happens inside Docker.",
        commands: ["mkdir -p ~/labs/multistage && cd ~/labs/multistage\ncat > main.go <<'EOF'\npackage main\n\nimport (\n\t\"fmt\"\n\t\"net/http\"\n)\n\nfunc main() {\n\thttp.HandleFunc(\"/\", func(w http.ResponseWriter, r *http.Request) { fmt.Fprintln(w, \"ok\") })\n\thttp.ListenAndServe(\":8080\", nil)\n}\nEOF"],
      },
      {
        title: "Build the naive image",
        body: "One stage: the compiler, source code and shell all ship to production.",
        commands: ["cat > Dockerfile.single <<'EOF'\nFROM golang:1.23\nWORKDIR /src\nCOPY main.go .\nRUN go mod init lab && go build -o /app .\nCMD [\"/app\"]\nEOF", "docker build -f Dockerfile.single -t lab-web:single ."],
      },
      {
        title: "Build the multi-stage image",
        body: "The first stage compiles. The final stage contains only the static binary on a distroless base, running as a non-root user.",
        commands: [
          "cat > Dockerfile <<'EOF'\nFROM golang:1.23-alpine AS build\nWORKDIR /src\nCOPY main.go .\nRUN go mod init lab && CGO_ENABLED=0 go build -ldflags=\"-s -w\" -o /app .\n\nFROM gcr.io/distroless/static-debian12:nonroot\nCOPY --from=build /app /app\nUSER nonroot\nEXPOSE 8080\nENTRYPOINT [\"/app\"]\nEOF",
          "docker build -t lab-web:multi .",
        ],
      },
      { title: "Compare", body: "Record both sizes in your reflection.", commands: ["docker images lab-web --format 'table {{.Tag}}\\t{{.Size}}'", "docker history lab-web:multi --format 'table {{.CreatedBy}}\\t{{.Size}}' | head -8"] },
      { title: "Run and verify", body: "The small image behaves the same and does not run as root.", commands: ["docker run -d --rm --name lab-web -p 127.0.0.1:8081:8080 lab-web:multi", "curl -s http://127.0.0.1:8081", "docker inspect lab-web:multi --format 'user={{.Config.User}}'", "docker stop lab-web"] },
      { title: "Check it with the Workbench", body: "Paste both Dockerfiles into the Dockerfile checker in the Workbench. Note which findings the multi-stage version removes." },
      { title: "Clean up", body: "Remove the images when you have recorded the numbers.", commands: ["docker rmi lab-web:single lab-web:multi"] },
    ],
    expectedResults: ["The single-stage image is hundreds of megabytes; the multi-stage image is around ten", "The container answers `ok` on port 8081", "The image's configured user is `nonroot`"],
    validation: [
      { text: "The multi-stage image runs as non-root", command: "docker inspect lab-web:multi --format '{{.Config.User}}'" },
      { text: "Before and after sizes are recorded in the reflection" },
      { text: "I can explain why the final image has no shell and why that is a security benefit" },
    ],
    troubleshooting: [
      { problem: "Pull of gcr.io/distroless fails", fix: "Check your connection or use `alpine:3.20` as the final stage with `RUN adduser -D app` and `USER app`." },
      { problem: "exec format error when running", fix: "The binary was built for another architecture. Rebuild without overriding --platform." },
    ],
    skills: ["docker-dockerfile", "docker-fundamentals"],
  },
  {
    slug: "docker-compose-app",
    title: "Multi-container app with Compose",
    category: "docker",
    difficulty: "medium",
    estMinutes: 75,
    summary: "Run a database, an admin UI and a reverse proxy together with health checks, a secret file and persistent storage.",
    prerequisites: ["Docker Desktop running", "Lab: Find the broken layer with container networks"],
    objectives: ["Describe a stack in one compose file", "Order start-up on health rather than on container start", "Persist data with a named volume"],
    tools: ["docker compose"],
    steps: [
      { title: "Create the project", body: "The database password lives in a file that is not committed, not in the compose file.", commands: ["mkdir -p ~/labs/compose-app && cd ~/labs/compose-app", "openssl rand -base64 18 > db_password.txt && chmod 600 db_password.txt", "printf 'server {\\n  listen 80;\\n  location / {\\n    proxy_pass http://adminer:8080;\\n  }\\n}\\n' > nginx.conf"] },
      {
        title: "Write compose.yaml",
        body: "Note the health check on the database and `condition: service_healthy` on the service that depends on it.",
        commands: [
          "cat > compose.yaml <<'EOF'\nservices:\n  db:\n    image: postgres:16-alpine\n    restart: unless-stopped\n    environment:\n      POSTGRES_DB: app\n      POSTGRES_PASSWORD_FILE: /run/secrets/db_password\n    secrets:\n      - db_password\n    volumes:\n      - dbdata:/var/lib/postgresql/data\n    healthcheck:\n      test: [\"CMD-SHELL\", \"pg_isready -U postgres -d app\"]\n      interval: 5s\n      timeout: 3s\n      retries: 10\n\n  adminer:\n    image: adminer:4\n    restart: unless-stopped\n    depends_on:\n      db:\n        condition: service_healthy\n\n  proxy:\n    image: nginx:1.27-alpine\n    restart: unless-stopped\n    ports:\n      - \"127.0.0.1:8080:80\"\n    volumes:\n      - ./nginx.conf:/etc/nginx/conf.d/default.conf:ro\n    depends_on:\n      - adminer\n\nsecrets:\n  db_password:\n    file: ./db_password.txt\n\nvolumes:\n  dbdata:\nEOF",
        ],
      },
      { title: "Validate, then start", body: "`config` catches syntax and schema errors before anything runs. Also paste the file into the Workbench Compose checker.", commands: ["docker compose config --quiet && echo valid", "docker compose up -d", "docker compose ps"] },
      { title: "Use it", body: "Open http://127.0.0.1:8080. System: PostgreSQL, server: db, user: postgres, password: contents of db_password.txt, database: app. Create a table with one row." },
      { title: "Prove persistence", body: "Remove the containers but not the volume. The table should still be there.", commands: ["docker compose down", "docker compose up -d", "docker compose exec db psql -U postgres -d app -c '\\dt'"] },
      { title: "Inspect networking", body: "Compose created a network. Only the proxy publishes a port; the database is not reachable from your host.", commands: ["docker compose exec proxy sh -c 'wget -qO- http://adminer:8080 | head -c 80'", "docker network ls --filter name=compose-app"] },
      { title: "Clean up", body: "-v also removes the named volume and its data.", commands: ["docker compose down -v", "rm -f db_password.txt"] },
    ],
    expectedResults: ["`docker compose ps` shows db as healthy before adminer starts", "The table you created survives `down` followed by `up`", "Only port 8080 on 127.0.0.1 is published"],
    validation: [
      { text: "The compose file is valid", command: "docker compose config --quiet && echo valid" },
      { text: "The database reports healthy", command: "docker compose ps db --format '{{.Health}}'" },
      { text: "I can explain why plain `depends_on` is not enough for a database" },
      { text: "I can explain what `down -v` deletes that `down` does not" },
    ],
    troubleshooting: [
      { problem: "Port 8080 is in use", fix: "Change the published port to `127.0.0.1:8090:80`." },
      { problem: "Adminer cannot connect", fix: "The server name is `db` (the service name), not localhost. Confirm the database is healthy with `docker compose ps`." },
      { problem: "Password is rejected after you changed db_password.txt", fix: "PostgreSQL only reads the password when the volume is first initialised. Run `docker compose down -v` and start again." },
    ],
    skills: ["docker-compose", "docker-networking-storage"],
    requires: ["net-container-debugging"],
  },
  {
    slug: "docker-image-scan",
    title: "Scan and harden an image",
    category: "docker",
    difficulty: "medium",
    estMinutes: 45,
    summary: "Scan an old image, read the report like an engineer rather than a checklist, fix what matters and set a gate you could use in CI.",
    prerequisites: ["Docker Desktop running", "Trivy installed (`brew install trivy` or see trivy.dev)", "Lab: Shrink an image with a multi-stage build"],
    objectives: ["Run a vulnerability scan and filter it sensibly", "Reduce findings by changing the base image", "Fail a build on a severity threshold"],
    tools: ["trivy", "docker"],
    steps: [
      { title: "Scan an old image", body: "An outdated tag gives you plenty to look at.", commands: ["trivy image --severity HIGH,CRITICAL nginx:1.21 | tail -30"] },
      { title: "Cut the noise", body: "`--ignore-unfixed` hides findings with no patch available. Those are worth knowing about but you cannot act on them today.", commands: ["trivy image --severity HIGH,CRITICAL --ignore-unfixed nginx:1.21 | tail -15"] },
      { title: "Compare with a current, smaller base", body: "Most findings come from the base image, not your code.", commands: ["trivy image --severity HIGH,CRITICAL --ignore-unfixed nginx:1.27-alpine | tail -15"] },
      { title: "Scan your own image and configuration", body: "Use the Dockerfile from the multi-stage lab. `trivy config` checks the Dockerfile itself for misconfiguration.", commands: ["cd ~/labs/multistage && docker build -t lab-web:multi . && trivy image --severity HIGH,CRITICAL lab-web:multi | tail -10", "trivy config ."] },
      { title: "Make it a gate", body: "A non-zero exit code is what fails a pipeline.", commands: ["trivy image --exit-code 1 --severity CRITICAL --ignore-unfixed nginx:1.21; echo \"exit code: $?\"", "trivy image --exit-code 1 --severity CRITICAL --ignore-unfixed lab-web:multi; echo \"exit code: $?\""] },
      { title: "Triage one finding", body: "Pick one CVE from the first scan. In the reflection, record: package, fixed version, whether the vulnerable code is reachable in an nginx container, and your decision (fix, accept with reason, or suppress)." },
    ],
    expectedResults: ["The old image reports many HIGH and CRITICAL findings; the current alpine image reports far fewer", "The gate returns exit code 1 for the old image", "One finding is triaged in writing"],
    validation: [{ text: "Trivy is installed", command: "trivy --version" }, { text: "Finding counts for old vs current image are recorded" }, { text: "I can explain why “zero CVEs” is not the goal and what is" }],
    troubleshooting: [
      { problem: "Trivy fails downloading its vulnerability database", fix: "It needs internet access on first run. Retry, or set `TRIVY_DB_REPOSITORY` to a mirror if your network blocks GHCR." },
      { problem: "The scan of lab-web:multi shows no OS packages", fix: "That is expected for a distroless static image. There is no package manager to report on." },
    ],
    skills: ["docker-security-registries", "sec-devsecops-pipeline"],
    requires: ["docker-multistage"],
  },
];

"""Rasta AI yuklama (stress) testi: N ta virtual foydalanuvchi bir vaqtda ishlaydi.

Har bir virtual foydalanuvchi o'z sessiyasi bilan kiradi, sahifa va API'larni ochib turadi
(oraliqda 1–4 s "o'ylaydi") va vaqti-vaqti bilan javon rasmini tahlilga yuboradi. Oxirida
har bir so'rov turi bo'yicha soni, xatolari va javob vaqti (p50/p95/max) chiqariladi.

Hisoblar faylda (parol buyruq tarixida qolmasin), har qatorda `login:parol`. Virtual
foydalanuvchilar hisoblarga navbat bilan taqsimlanadi. Tahlil uchun korxona admini hisobi
kerak (agent hisobi tahlilni faqat ochiq tashrif ichida qila oladi).

PRODDA faqat alohida test korxonasi bilan va ish vaqtidan tashqarida ishlating: har bir
tahlil shu korxona hisobotlariga yoziladi.

    python scripts/load_test.py --base https://rastaai.uz --accounts load_accounts.txt \
        --users 50 --duration 300 --image data/samples/shelf.jpg --analyze-every 60
    # eng yomon holat: hamma bir paytda rasm yuboradi
    python scripts/load_test.py ... --burst
"""
from __future__ import annotations

import argparse
import asyncio
import random
import statistics
import time
from collections import Counter, defaultdict
from pathlib import Path

import httpx

READS = [  # (nom, yo'l, og'irlik)
    ("page /", "/", 2),
    ("api/session", "/api/session", 3),
    ("api/overview", "/api/overview?days=30", 2),
    ("api/reports", "/api/reports", 2),
    ("api/stores", "/api/stores", 1),
    ("api/field/overview", "/api/field/overview", 1),
    ("api/analyze/products", "/api/analyze/products", 1),
]


class Stats:
    def __init__(self):
        self.times = defaultdict(list)
        self.codes = defaultdict(Counter)

    def add(self, name, seconds, code):
        self.times[name].append(seconds)
        self.codes[name][code] += 1

    def report(self, wall):
        def pct(values, p):
            values = sorted(values)
            return values[min(len(values) - 1, int(round(p / 100 * (len(values) - 1))))]
        total = sum(len(v) for v in self.times.values())
        print(f"\n{total} ta so'rov, {wall:.0f} s ({total / max(wall, 1):.1f} so'rov/s)\n")
        print(f"{'sorov':24} {'soni':>6} {'xato':>6} {'p50':>8} {'p95':>8} {'max':>8}  javob kodlari")
        for name in sorted(self.times):
            values, codes = self.times[name], self.codes[name]
            bad = sum(n for code, n in codes.items() if not (isinstance(code, int) and code < 400))
            print(f"{name:24} {len(values):6} {bad:6} {statistics.median(values):7.2f}s "
                  f"{pct(values, 95):7.2f}s {max(values):7.2f}s  "
                  + ", ".join(f"{code}x{n}" for code, n in codes.most_common()))


async def timed(stats, name, coro):
    started = time.monotonic()
    try:
        response = await coro
        code = response.status_code
    except httpx.HTTPError as error:
        response, code = None, type(error).__name__
    stats.add(name, time.monotonic() - started, code)
    return response


async def analyze(client, stats, image: bytes):
    files = {"image": ("shelf.jpg", image, "image/jpeg")}
    response = await timed(stats, "api/analyze", client.post("/api/analyze", files=files))
    if response is not None and response.status_code == 200:
        # serverning o'zi o'lchagan tahlil vaqti (navbat va tarmoqsiz) — farqi kutish va yuklash
        server_ms = response.json().get("time_ms")
        if isinstance(server_ms, (int, float)):
            stats.add("  (server ichida)", server_ms / 1000, 200)
    return response


async def virtual_user(index, args, account, stats, image, start_gate, burst_gate):
    username, password = account
    await asyncio.sleep(index * args.ramp / max(args.users, 1))     # kirishlar bir zumda emas
    async with httpx.AsyncClient(base_url=args.base, timeout=args.timeout, follow_redirects=True,
                                 headers={"X-Rasta-Request": "1"}) as client:
        login = await timed(stats, "api/session/login", client.post(
            "/api/session/login", json={"username": username, "password": password}))
        if login is None or login.status_code != 200:
            detail = login.json().get("detail") if login is not None and login.headers.get(
                "content-type", "").startswith("application/json") else None
            print(f"[{index}] {username!r} kira olmadi: {login.status_code if login else 'tarmoq xatosi'} {detail or ''}",
                  flush=True)
            return
        await start_gate.wait()
        if args.burst:
            await burst_gate.wait()
            await analyze(client, stats, image)
            return
        deadline = time.monotonic() + args.duration
        next_analysis = time.monotonic() + random.uniform(0, args.analyze_every) if image else float("inf")
        names, paths, weights = [r[0] for r in READS], [r[1] for r in READS], [r[2] for r in READS]
        while time.monotonic() < deadline:
            if time.monotonic() >= next_analysis:
                await analyze(client, stats, image)
                next_analysis = time.monotonic() + random.expovariate(1 / args.analyze_every)
            else:
                i = random.choices(range(len(READS)), weights)[0]
                await timed(stats, names[i], client.get(paths[i]))
            await asyncio.sleep(random.uniform(1, 4))


async def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--base", required=True, help="masalan https://rastaai.uz yoki http://127.0.0.1:8081")
    parser.add_argument("--accounts", required=True, type=Path, help="har qatorda login:parol")
    parser.add_argument("--users", type=int, default=50)
    parser.add_argument("--duration", type=float, default=300, help="soniya")
    parser.add_argument("--ramp", type=float, default=20, help="hamma kirib bo'lishi uchun soniya")
    parser.add_argument("--image", type=Path, help="tahlil uchun javon rasmi (bo'lmasa tahlil qilinmaydi)")
    parser.add_argument("--analyze-every", type=float, default=60,
                        help="har bir foydalanuvchi o'rtacha necha soniyada bir rasm yuboradi")
    parser.add_argument("--burst", action="store_true", help="hamma bir paytda bittadan rasm yuboradi")
    parser.add_argument("--timeout", type=float, default=300)
    args = parser.parse_args()

    accounts = [tuple(line.strip().split(":", 1)) for line in args.accounts.read_text(encoding="utf-8-sig").splitlines()
                if ":" in line and not line.lstrip().startswith("#")]
    if not accounts:
        raise SystemExit("Hisoblar fayli bo'sh")
    image = args.image.read_bytes() if args.image else None
    if args.burst and not image:
        raise SystemExit("--burst uchun --image kerak")

    stats, start_gate, burst_gate = Stats(), asyncio.Event(), asyncio.Event()
    tasks = [asyncio.create_task(virtual_user(i, args, accounts[i % len(accounts)], stats, image,
                                              start_gate, burst_gate)) for i in range(args.users)]
    await asyncio.sleep(args.ramp + 1)
    print(f"{args.users} ta foydalanuvchi kirdi, test boshlandi…", flush=True)
    started = time.monotonic()
    start_gate.set()
    burst_gate.set()
    await asyncio.gather(*tasks)
    stats.report(time.monotonic() - started)


if __name__ == "__main__":
    asyncio.run(main())

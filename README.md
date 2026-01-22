Sales Order Desktop App

A cross-platform desktop Sales Order application built with Electron and Vue, designed for fast and reliable sales workflows with backend (ERPNext or API-based) integration.

This guide is written for beginners who want to run the app locally and build a Windows .exe application.

What This Project Uses

Electron – to create a desktop application

Vue – for the user interface

Node.js – runtime for Electron

Vite – frontend build tool

System Requirements (Windows)

Before starting, make sure you have:

Windows 10 or later

Node.js (LTS version)
Download from: https://nodejs.org

After installation, verify:

node -v
npm -v


Git (optional but recommended)
Download from: https://git-scm.com

Getting the Project
Option 1: Clone using Git
git clone https://github.com/<your-username>/<repo-name>.git
cd <repo-name>

Option 2: Download ZIP

Click Code → Download ZIP

Extract the folder

Open the folder in Command Prompt / PowerShell

Install Dependencies

Inside the project folder, run:

npm install


This installs all required packages.

Run the App in Development Mode
npm run dev


What happens:

Vue runs in development mode

Electron launches a desktop window

Hot reload is enabled (changes update automatically)

Project Structure (Simple Explanation)
project-root/
│
├─ electron/          # Electron main & preload files
│  ├─ main.js
│  ├─ preload.js
│
├─ src/               # Vue frontend code
│  ├─ App.vue
│  ├─ main.js
│
├─ public/            # Static assets
├─ package.json       # Project scripts & dependencies
└─ README.md

Build Windows Application (.exe)

This step creates an installable Windows app.

Step 1: Build the frontend
npm run build

Step 2: Package Electron app
npm run build:win


After completion, you will find the Windows build in:

dist/
or
release/


Look for:

.exe installer
OR

Portable .exe file

Running the Built App

Double-click the generated .exe

Windows SmartScreen may warn (normal for unsigned apps)

Click More info → Run anyway

Common Problems & Fixes
node not recognized

✔ Restart terminal
✔ Reinstall Node.js and check “Add to PATH”

App window opens but is blank

✔ Run npm run build before packaging
✔ Check main.js load URL / file path

Antivirus deletes .exe

✔ Add project folder to exclusions
✔ Unsigned Electron apps often trigger false positives

Customization

You can:

Change app name & icon in package.json

Modify UI in src/App.vue

Configure backend API in preload or renderer files

License

MIT License – free to use, modify, and distribute.

Who This Is For

Beginners learning Electron

Developers converting web apps into Windows apps

ERP / Sales system desktop tools

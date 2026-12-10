@echo off
setlocal EnableExtensions DisableDelayedExpansion
title Browser Game Radar - Publish to production
set "RELEASE_ROOT=%LOCALAPPDATA%\BrowserGameRadar\production-release"
set "CHECKOUT=%RELEASE_ROOT%\checkout"
set "LOCK=%RELEASE_ROOT%\publish.lock"
set "RESULT=1"
set "IN_CHECKOUT="
echo.
echo Browser Game Radar - Publish latest approved main
echo Both Cloudflare and Netlify will be updated after validation.
echo Your development folder will not be modified.
echo.
where git >nul 2>&1 || goto tools_missing
where node >nul 2>&1 || goto tools_missing
where npm >nul 2>&1 || goto tools_missing
node -e "process.exit(process.versions.node.split('.')[0] === '24' ? 0 : 1)"
if errorlevel 1 goto node_version
if not defined LOCALAPPDATA goto failed
if not exist "%RELEASE_ROOT%\" mkdir "%RELEASE_ROOT%"
if not exist "%RELEASE_ROOT%\" goto failed
mkdir "%LOCK%" 2>nul
if errorlevel 1 goto locked
if exist "%CHECKOUT%\.git" goto sync
if exist "%CHECKOUT%\" goto invalid_checkout
echo Creating private local release checkout (first use only)...
git clone --branch main --single-branch https://github.com/bracko87/BrowserGameRadar.git "%CHECKOUT%"
if errorlevel 1 goto cleanup
:sync
pushd "%CHECKOUT%"
if errorlevel 1 goto cleanup
set "IN_CHECKOUT=1"
git remote get-url origin | findstr /I /X /C:"https://github.com/bracko87/BrowserGameRadar.git" /C:"https://github.com/bracko87/BrowserGameRadar" /C:"git@github.com:bracko87/BrowserGameRadar.git" >nul
if errorlevel 1 goto invalid_checkout
git branch --show-current | findstr /X /C:"main" >nul
if errorlevel 1 goto invalid_checkout
git status --porcelain --untracked-files=all > "%LOCK%\status.txt"
if errorlevel 1 goto cleanup
for %%F in ("%LOCK%\status.txt") do if not "%%~zF"=="0" goto dirty
echo Downloading latest main...
git pull --ff-only origin main
if errorlevel 1 goto cleanup
git rev-parse HEAD:package.json HEAD:package-lock.json > "%LOCK%\dependencies.txt"
if errorlevel 1 goto cleanup
if not exist "node_modules\wrangler\bin\wrangler.js" goto install
if not exist "%RELEASE_ROOT%\dependencies.txt" goto install
fc /b "%LOCK%\dependencies.txt" "%RELEASE_ROOT%\dependencies.txt" >nul 2>&1
if not errorlevel 1 goto publish
:install
echo Installing locked dependencies...
call npm ci
if errorlevel 1 goto cleanup
copy /y "%LOCK%\dependencies.txt" "%RELEASE_ROOT%\dependencies.txt" >nul
if errorlevel 1 goto cleanup
:publish
echo Starting coordinated production release...
call npm run release:production
if errorlevel 1 goto cleanup
set "RESULT=0"
goto cleanup
:dirty
echo Release checkout has local changes. No files will be overwritten.
git status --short
goto cleanup
:invalid_checkout
echo Invalid release checkout. Check "%CHECKOUT%".
goto cleanup
:cleanup
if defined IN_CHECKOUT popd
if exist "%LOCK%\status.txt" del "%LOCK%\status.txt"
if exist "%LOCK%\dependencies.txt" del "%LOCK%\dependencies.txt"
rmdir "%LOCK%" 2>nul
if "%RESULT%"=="0" goto success
goto failed
:locked
echo Another publish may be running. Do not start a second release.
echo If no release is running, inspect "%LOCK%" before removing it.
goto failed
:tools_missing
echo Git, Node.js and npm must be available on PATH.
goto failed
:node_version
echo This project requires Node.js 24.
goto failed
:success
echo.
echo PUBLISHED - both services verified.
echo https://www.browsergameradar.com
pause
exit /b 0
:failed
echo.
echo NOT VERIFIED AS PUBLISHED. See the error above.
echo If a provider deployment was attempted, check its deployment history.
pause
exit /b 1

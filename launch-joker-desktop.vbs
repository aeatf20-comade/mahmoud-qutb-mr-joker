Set WshShell = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")
rootDir = "c:\Users\Hp\OneDrive\Desktop\mahmoud-landing"
WshShell.CurrentDirectory = rootDir
WshShell.Run "wscript.exe """ & rootDir & "\start-joker-bridge.vbs""", 0, False
WScript.Sleep 1200
chromePath = "C:\Program Files\Google\Chrome\Application\chrome.exe"
profileDir = rootDir & "\.mr-joker-chrome-profile"
cacheDirs = Array("Cache", "Code Cache", "GPUCache", "DawnCache", "Service Worker", "GrShaderCache")
For Each cacheName In cacheDirs
  cachePath = profileDir & "\" & cacheName
  If fso.FolderExists(cachePath) Then fso.DeleteFolder cachePath, True
Next
targetUrl = "http://localhost:3000/command-center.html?v=2.0"
If fso.FileExists(chromePath) Then
  WshShell.Run """" & chromePath & """ --user-data-dir=" & profileDir & " --profile-directory=MrJoker --disable-cache --disk-cache-size=1 --media-cache-size=1 --disable-application-cache --app=" & targetUrl, 1, False
Else
  WshShell.Run "cmd /c start """" """ & targetUrl & """", 0, False
End If

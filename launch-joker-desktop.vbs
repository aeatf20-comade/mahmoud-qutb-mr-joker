Set WshShell = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")
WshShell.CurrentDirectory = "c:\Users\Hp\OneDrive\Desktop\mahmoud-landing"
WshShell.Run "wscript.exe ""c:\Users\Hp\OneDrive\Desktop\mahmoud-landing\start-joker-bridge.vbs""", 0, False
WScript.Sleep 1200
chromePath = "C:\Program Files\Google\Chrome\Application\chrome.exe"
If fso.FileExists(chromePath) Then
  WshShell.Run """" & chromePath & """ --app=http://localhost:3000/command-center", 1, False
Else
  WshShell.Run "cmd /c start """" ""http://localhost:3000/command-center""", 0, False
End If

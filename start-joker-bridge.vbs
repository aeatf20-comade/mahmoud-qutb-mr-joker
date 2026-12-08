Set WshShell = CreateObject("WScript.Shell")
WshShell.CurrentDirectory = "c:\Users\Hp\OneDrive\Desktop\mahmoud-landing"
WshShell.Run "cmd /c ""c:\Users\Hp\OneDrive\Desktop\mahmoud-landing\start-joker-bridge.bat""", 0, False

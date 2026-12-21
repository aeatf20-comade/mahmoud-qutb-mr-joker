Option Explicit
Dim shell, fso, root, ps1, command, exitCode
Set shell = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")
root = fso.GetParentFolderName(fso.GetParentFolderName(WScript.ScriptFullName))
ps1 = fso.BuildPath(root, "scripts\start-dev-server-task.ps1")
command = "powershell.exe -NoProfile -NonInteractive -ExecutionPolicy Bypass -WindowStyle Hidden -File """ & ps1 & """"
exitCode = shell.Run(command, 0, True)
WScript.Quit exitCode

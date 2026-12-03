' George Video Paneli: arka planda, pencere acmadan baslatir
Set fso = CreateObject("Scripting.FileSystemObject")
root = fso.GetParentFolderName(fso.GetParentFolderName(fso.GetParentFolderName(WScript.ScriptFullName)))
Set sh = CreateObject("WScript.Shell")
sh.CurrentDirectory = root
sh.Run """" & root & "\panel\.venv\Scripts\pythonw.exe"" """ & root & "\panel\run.py""", 0, False

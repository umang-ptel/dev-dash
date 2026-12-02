' Runs scripts/gh-refresh.mjs with no console window (for Windows Task Scheduler).
' WINDOWS ONLY. On macOS/Linux there is no wscript: ask the user before scheduling gh-refresh.mjs another way.
Dim fso, dir
Set fso = CreateObject("Scripting.FileSystemObject")
dir = fso.GetParentFolderName(WScript.ScriptFullName)
CreateObject("WScript.Shell").Run "node """ & dir & "\gh-refresh.mjs""", 0, False

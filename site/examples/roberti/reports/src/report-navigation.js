/* Reports belongs to the workspace in browser and native FileMaker builds. */
document.getElementById('workspaceReturn').addEventListener('click',event=>{
  if (state.saving || state.pendingChanges?.size) {
    event.preventDefault();
    showNotice('Save or discard your changes before returning to the workspace.');
    return;
  }
  if (window.RobertiWorkspaceReportHost) {
    event.preventDefault(); window.RobertiWorkspaceReportHost.back(window);
  } else if (window.FileMaker?.PerformScript) {
    event.preventDefault(); window.FileMaker.PerformScript('ROBERTI - Open Workspace','');
  }
});

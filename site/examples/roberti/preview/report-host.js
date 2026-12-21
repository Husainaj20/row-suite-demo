/* The sample adapter uses the real report scripts, without inline script CSP exceptions. */
if (parent === window) location.replace('/row-suite-demo/examples/roberti/#reports');
var regeneratorRuntime=window.regeneratorRuntime||{};
window.RobertiWorkspaceReportHost=parent.RobertiWorkspaceReports;
window.RobertiReportBridge={loadTimeoutMs:180000,cancelLoad:()=>parent.RobertiWorkspaceReports.cancelLoad(window),perform:(name,parameter)=>parent.RobertiWorkspaceReports.perform(name,parameter,window),get connected(){return parent.RobertiWorkspaceReports.connected;},canRefresh(){return state.loaded&&!state.error&&!state.loading&&!state.saving&&!state.pendingChanges.size;},canLeave(){return !state.saving&&!state.pendingChanges.size;}};

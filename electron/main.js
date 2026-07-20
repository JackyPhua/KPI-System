const { app, BrowserWindow, dialog } = require('electron');
const path = require('path');
const { autoUpdater } = require('electron-updater');
const { startServer } = require('../server/index');

const PORT = 3847;
let mainWindow;
let serverHandle;

autoUpdater.autoDownload = true;
autoUpdater.autoInstallOnAppQuit = false;

function getAppRoot() {
  return app.isPackaged
    ? path.join(process.resourcesPath, 'app.asar')
    : path.join(__dirname, '..');
}

function setupAutoUpdater() {
  if (!app.isPackaged) return;

  autoUpdater.on('update-available', (info) => {
    console.log('Update available:', info.version);
  });

  autoUpdater.on('update-not-available', () => {
    console.log('App is up to date');
  });

  autoUpdater.on('download-progress', (progress) => {
    console.log('Downloading update:', Math.round(progress.percent) + '%');
  });

  autoUpdater.on('update-downloaded', (info) => {
    console.log('Update downloaded:', info.version);
    dialog.showMessageBox(mainWindow, {
      type: 'info',
      title: 'Update Ready',
      message: `Service KPI v${info.version} is ready to install.`,
      detail: 'The app will restart now to complete the update. Your data will be kept.',
      buttons: ['Restart Now'],
      defaultId: 0,
      noLink: true,
    }).then(() => {
      autoUpdater.quitAndInstall(false, true);
    });
  });

  autoUpdater.on('error', (err) => {
    console.error('Auto-update error:', err.message);
  });

  autoUpdater.checkForUpdatesAndNotify().catch(err => {
    console.log('Update check skipped:', err.message);
  });
}

async function createWindow() {
  const dbPath = path.join(app.getPath('userData'), 'service_kpi.db');
  process.env.SERVICE_KPI_DB_PATH = dbPath;

  serverHandle = await startServer({
    port: PORT,
    staticDir: getAppRoot(),
    dbPath,
  });

  mainWindow = new BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 1024,
    minHeight: 640,
    title: 'Service KPI',
    show: false,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
    },
  });

  mainWindow.loadURL(`http://127.0.0.1:${PORT}/`);

  mainWindow.once('ready-to-show', () => {
    mainWindow.maximize();
    mainWindow.show();
    setupAutoUpdater();
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

app.whenReady().then(createWindow).catch(err => {
  dialog.showErrorBox('Service KPI failed to start', String(err.message || err));
  app.quit();
});

app.on('window-all-closed', () => {
  if (serverHandle?.server) serverHandle.server.close();
  if (process.platform !== 'darwin') app.quit();
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow();
});

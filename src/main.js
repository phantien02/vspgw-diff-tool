import './styles/index.css';
import './styles/layout.css';
import { App } from './ui/app.js';

const appRoot = document.getElementById('app');
const app = new App(appRoot);

console.log('vSPGW Config Diff Tool initialized');

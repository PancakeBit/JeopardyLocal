import { mount } from 'svelte';
import '../styles/app.css';
import Landing from './landing/Landing.svelte';

mount(Landing, { target: document.getElementById('app') });

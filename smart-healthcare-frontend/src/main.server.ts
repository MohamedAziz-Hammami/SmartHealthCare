import { mergeApplicationConfig, ApplicationConfig } from '@angular/core';
import { AppComponent } from './app/app';  // Change App to AppComponent
import { appConfig } from './app/app.config';
import { serverConfig } from './app/app.config.server';

const config = mergeApplicationConfig(appConfig, serverConfig);

export default AppComponent;  // Change App to AppComponent
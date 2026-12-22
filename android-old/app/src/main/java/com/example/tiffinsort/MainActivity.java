package com.example.tiffinsort;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    new Thread(
        () -> {
        // Initialize the Google Mobile Ads SDK on a background thread.
        MobileAds.initialize(this, initializationStatus -> {});
    })
            .start();
}

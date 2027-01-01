package com.retroarch.browser.retroactivity;

public class RetroActivityFuture extends android.app.Activity {
    @Override protected void onCreate(android.os.Bundle b) { super.onCreate(b); android.util.Log.i("FAKERA", getIntent().getStringExtra("ROM") + "|" + getIntent().getStringExtra("LIBRETRO")); }
}

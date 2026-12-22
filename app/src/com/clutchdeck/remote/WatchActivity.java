package com.clutchdeck.remote;

import android.app.Activity;
import android.os.Bundle;
import android.content.Intent;
import android.net.Uri;
import android.graphics.Typeface;
import android.webkit.*;
import android.widget.*;
import java.util.Collections;

/** The player never inherits the controller JavaScript bridge. */
public final class WatchActivity extends Activity {
    WebView player;
    @Override public void onCreate(Bundle b){
        super.onCreate(b);
        String id=getIntent().getStringExtra("video");
        if(id==null||!id.matches("[a-zA-Z0-9_-]{11}")){finish();return;}
        LinearLayout body=new LinearLayout(this);body.setOrientation(LinearLayout.VERTICAL);
        body.setFitsSystemWindows(true);
        LinearLayout bar=new LinearLayout(this);
        Button back=new Button(this);back.setText("Back to deck");back.setOnClickListener(v->finish());
        Button full=new Button(this);full.setText("Open YouTube");full.setOnClickListener(v->{
            try{startActivity(new Intent(Intent.ACTION_VIEW,Uri.parse("https://www.youtube.com/watch?v="+id)));}catch(Exception ignored){}
        });
        for(Button btn:new Button[]{back,full}){
            try{btn.setTypeface(Typeface.createFromAsset(getAssets(),"PlusJakartaSans.ttf"));}catch(Exception ignored){}
            bar.addView(btn,new LinearLayout.LayoutParams(0,-2,1f));
        }
        body.addView(bar);player=new WebView(this);
        body.addView(player,new LinearLayout.LayoutParams(-1,0,1f));setContentView(body);
        player.setBackgroundColor(0xff000000);
        player.setWebViewClient(new WebViewClient(){
            @Override public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest r){
                return r.isForMainFrame();
            }
        });
        WebSettings s=player.getSettings();s.setAllowFileAccess(false);s.setAllowContentAccess(false);s.setJavaScriptEnabled(true);s.setDomStorageEnabled(true);
        player.loadUrl("https://www.youtube.com/embed/"+id+"?playsinline=1",Collections.singletonMap("Referer","https://com.clutchdeck.remote/"));
    }
    @Override public void onPause(){if(player!=null)player.onPause();super.onPause();}
    @Override public void onResume(){super.onResume();if(player!=null)player.onResume();}
    @Override public void onDestroy(){if(player!=null)player.destroy();super.onDestroy();}
}

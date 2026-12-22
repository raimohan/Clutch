package com.clutchdeck.remote;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.SurfaceTexture;
import android.hardware.Camera;
import android.os.Bundle;
import android.view.*;
import android.widget.*;
import com.google.zxing.*;
import com.google.zxing.common.HybridBinarizer;
import com.google.zxing.qrcode.QRCodeReader;
import java.util.List;
import java.util.concurrent.*;

@SuppressWarnings("deprecation")
public final class ScanActivity extends Activity implements TextureView.SurfaceTextureListener {
    private final ExecutorService worker=Executors.newSingleThreadExecutor();
    private TextureView surface;
    private Camera camera;
    private final QRCodeReader reader=new QRCodeReader();
    private boolean resumed;
    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        FrameLayout layout=new FrameLayout(this);
        layout.setBackgroundColor(Color.BLACK);
        surface=new TextureView(this);
        surface.setSurfaceTextureListener(this);
        layout.addView(surface);
        TextView info=new TextView(this);info.setText("Scan Clutch Desktop or OBS QR\nKeep your code inside the frame");
        info.setTextColor(Color.WHITE);info.setBackgroundColor(Color.BLACK);info.setTextSize(17);info.setGravity(Gravity.CENTER);info.setPadding(36,72,36,48);
        layout.addView(info,new FrameLayout.LayoutParams(-1,-2,Gravity.TOP));
        Button cancel=new Button(this);cancel.setText("Cancel");cancel.setOnClickListener(v->finish());
        try {
            Typeface face=Typeface.createFromAsset(getAssets(),"PlusJakartaSans.ttf");
            info.setTypeface(face);
            cancel.setTypeface(face);
        } catch (RuntimeException ignored) { /* Keep camera pairing usable on older font engines. */ }
        cancel.setBackgroundTintList(android.content.res.ColorStateList.valueOf(0xff202020));
        cancel.setTextColor(Color.WHITE);
        FrameLayout.LayoutParams pin=new FrameLayout.LayoutParams(-1,-2,Gravity.BOTTOM);
        pin.setMargins(60,40,60,108);layout.addView(cancel,pin);setContentView(layout);
    }
    @Override protected void onResume(){super.onResume();resumed=true;if(surface.isAvailable())start();}
    @Override protected void onPause(){resumed=false;stop();super.onPause();}
    @Override protected void onDestroy(){worker.shutdownNow();super.onDestroy();}
    private void stop(){if(camera!=null){camera.setOneShotPreviewCallback(null);camera.stopPreview();camera.release();camera=null;}}
    private void start(){
        if(camera!=null || !resumed)return;
        try {
            camera=Camera.open();
            Camera.Parameters params=camera.getParameters();
            Camera.Size size=params.getPreviewSize();
            int best=Integer.MAX_VALUE;
            for(Camera.Size s:params.getSupportedPreviewSizes()){
                int score=Math.abs(s.width-1280)+Math.abs(s.height-720);
                if(score<best){size=s;best=score;}
            }
            params.setPreviewSize(size.width,size.height);
            List<String> modes=params.getSupportedFocusModes();
            if(modes!=null && modes.contains(Camera.Parameters.FOCUS_MODE_CONTINUOUS_PICTURE))
                params.setFocusMode(Camera.Parameters.FOCUS_MODE_CONTINUOUS_PICTURE);
            camera.setParameters(params);
            Camera.CameraInfo ci=new Camera.CameraInfo();Camera.getCameraInfo(0,ci);
            int deg=(ci.orientation-90*getWindowManager().getDefaultDisplay().getRotation()+360)%360;
            camera.setDisplayOrientation(deg);
            int w=surface.getWidth(),h=surface.getHeight();
            double scale=(deg%180==0)?(double)size.width/size.height:(double)size.height/size.width;
            surface.setLayoutParams(new FrameLayout.LayoutParams(w,Math.min(h,(int)(w/scale)),Gravity.CENTER));
            camera.setPreviewTexture(surface.getSurfaceTexture());camera.startPreview();frame(camera);
        }catch(Exception e){setResult(RESULT_CANCELED,new Intent());finish();}
    }
    private void frame(Camera active){
        if(active==null || active!=camera || !resumed)return;
        active.setOneShotPreviewCallback((data,src)->{
            if(src!=camera || data==null || worker.isShutdown())return;
            Camera.Size s=src.getParameters().getPreviewSize();
            worker.execute(()->{
                try {
                    LuminanceSource image=new PlanarYUVLuminanceSource(data,s.width,s.height,0,0,s.width,s.height,false);
                    String text=reader.decode(new BinaryBitmap(new HybridBinarizer(image))).getText();
                    if(text!=null && (text.startsWith("obsws://") || text.startsWith("clutch://")) && text.length()<1024){
                        runOnUiThread(()->{if(src==camera){setResult(RESULT_OK,new Intent().putExtra("text",text));finish();}});
                        return;
                    }
                }catch(Exception ignored){}finally{reader.reset();}
                surface.postDelayed(()->frame(src),70);
            });
        });
    }
    @Override public void onSurfaceTextureAvailable(SurfaceTexture s,int w,int h){start();}
    @Override public void onSurfaceTextureSizeChanged(SurfaceTexture s,int w,int h){}
    @Override public boolean onSurfaceTextureDestroyed(SurfaceTexture s){stop();return true;}
    @Override public void onSurfaceTextureUpdated(SurfaceTexture s){}
}

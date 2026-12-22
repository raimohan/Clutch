package com.clutchdeck.remote;

import java.net.Proxy;
import javax.net.ssl.*;
import java.security.cert.*;
import java.security.MessageDigest;
import java.util.Locale;
import java.util.concurrent.TimeUnit;
import okhttp3.OkHttpClient;
import okhttp3.Request;
import okhttp3.Response;
import okhttp3.WebSocket;
import okhttp3.WebSocketListener;

/** Controller transport. No DNS, public destinations, proxy or redirects here. */
final class Transport {
    interface Sink { void post(int id, String kind, String data); }
    private final Sink sink;
    private final OkHttpClient client = new OkHttpClient.Builder()
        .proxy(Proxy.NO_PROXY).followRedirects(false).followSslRedirects(false)
        .retryOnConnectionFailure(false).connectTimeout(4,TimeUnit.SECONDS)
        .writeTimeout(2,TimeUnit.SECONDS).pingInterval(5,TimeUnit.SECONDS).build();
    private WebSocket wire;
    private int session;

    Transport(Sink sink) { this.sink = sink; }
    static boolean local(String ip) {
        if (ip == null || !ip.matches("(0|[1-9][0-9]{0,2})(\\.(0|[1-9][0-9]{0,2})){3}")) return false;
        String[] n=ip.split("\\.");
        for (String s:n) if (Integer.parseInt(s)>255) return false;
        int a=Integer.parseInt(n[0]), b=Integer.parseInt(n[1]);
        return a==10 || a==127 || (a==192 && b==168) || (a==172 && b>=16 && b<=31) || (a==100 && b>=64 && b<=127);
    }
    synchronized void connect(final int id,String ip,int port) {
        open(id,ip,port,null,null,false);
    }
    synchronized void open(final int id,String ip,int port,String pin,String token,boolean desk) {
        close(session);
        if (!local(ip) || port<1 || port>65535) {
            sink.post(id,"error","Use the PC’s private IPv4 address and port.");
            return;
        }
        session=id;
        try {
            OkHttpClient active=client;
            Request.Builder req=new Request.Builder();
            String base=ip+":"+port;
            if(pin!=null) {
                if(!pin.matches("[0-9a-f]{64}")||token==null||!token.matches("[0-9a-f]{64}"))throw new IllegalArgumentException();
                X509TrustManager tm=new X509TrustManager(){
                    public X509Certificate[] getAcceptedIssuers(){return new X509Certificate[0];}
                    public void checkClientTrusted(X509Certificate[] chain,String type)throws CertificateException{throw new CertificateException();}
                    public void checkServerTrusted(X509Certificate[] chain,String type)throws CertificateException{
                        if(chain==null||chain.length==0)throw new CertificateException();
                        try {
                            chain[0].checkValidity();
                            byte[] sha=MessageDigest.getInstance("SHA-256").digest(chain[0].getEncoded());
                            StringBuilder b=new StringBuilder();
                            for(byte v:sha)b.append(String.format(Locale.US,"%02x",v&255));
                            if(!b.toString().equals(pin))throw new CertificateException("Scan the current PC QR again.");
                        }catch(java.security.NoSuchAlgorithmException e){throw new CertificateException(e);}
                    }
                };
                SSLContext tls=SSLContext.getInstance("TLS");
                tls.init(null,new TrustManager[]{tm},null);
                active=client.newBuilder().sslSocketFactory(tls.getSocketFactory(),tm).build();
                req.url("wss://"+base+(desk?"/desk":"/obs")).header("Authorization","Bearer "+token);
            }else req.url("ws://"+base+"/");
            wire=active.newWebSocket(req.build(),
                new WebSocketListener() {
                    public void onMessage(WebSocket ws, String data) {
                        if (data.length()>6000000) { ws.cancel(); sink.post(id,"error","Response too large"); return; }
                        sink.post(id,"message",data);
                    }
                    public void onClosing(WebSocket ws, int code, String reason) {
                        ws.close(1000,null); sink.post(id,"close",String.valueOf(code));
                    }
                    public void onFailure(WebSocket ws,Throwable t,Response response) {
                        String msg="PC not reachable. Check the USB or Wi-Fi address and Windows Firewall.";
                        if(response!=null&&response.code()==403)msg="Pairing refused. Choose Unpair & stop on the PC, then scan again.";
                        else if(t instanceof SSLException)msg="PC identity changed. Scan the new Clutch Desktop QR.";
                        else if(t instanceof java.net.ConnectException)msg="Connection refused. Check the PC address, port and running server.";
                        else if(t instanceof java.net.SocketTimeoutException)msg="PC timed out. Check the active adapter and firewall.";
                        sink.post(id,"network",msg);
                    }
                });
        } catch (Exception ex) { sink.post(id,"error","Connection failed"); }
    }
    synchronized boolean send(int id,String data) {
        return wire!=null && id==session && wire.send(data);
    }
    synchronized void close(int id) {
        if (session==id && wire!=null) { wire.cancel(); wire=null; }
    }
    synchronized void destroy() {
        close(session);
        client.dispatcher().executorService().shutdown();
        client.connectionPool().evictAll();
    }
}

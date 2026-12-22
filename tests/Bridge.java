package com.clutchdeck.remote;

import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.Base64;

public class Bridge {
    public static void main(String[] args)throws Exception{
        Transport.Sink out=(id,type,data)->System.out.println(id+" "+type+" "+Base64.getEncoder().encodeToString(data.getBytes(StandardCharsets.UTF_8)));
        Transport desk=new Transport(out),obs=new Transport(out);
        BufferedReader in=new BufferedReader(new InputStreamReader(System.in,StandardCharsets.UTF_8));
        for(String line;(line=in.readLine())!=null;){
            String[] parts=line.split(" ",3);
            int id=Integer.parseInt(parts[0]);
            Transport t=id<0?desk:obs;
            switch(parts[1]){
                case "paired": String[] p=parts[2].split(" ");t.open(id,"127.0.0.1",Integer.parseInt(p[0]),p[1],p[2],id<0);break;
                case "open": t.connect(id,"127.0.0.1",Integer.parseInt(parts[2]));break;
                case "send": if(!t.send(id,parts[2]))System.out.println(id+" close MTAwNg==");break;
                case "close": t.close(id);break;
            }
        }
        desk.destroy();obs.destroy();
        System.exit(0);
    }
}

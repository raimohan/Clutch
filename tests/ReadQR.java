import com.google.zxing.*;
import com.google.zxing.common.HybridBinarizer;
import com.google.zxing.qrcode.QRCodeReader;
import java.awt.image.BufferedImage;
import javax.imageio.ImageIO;
class ReadQR {
    public static void main(String[] args)throws Exception{
        BufferedImage b=ImageIO.read(System.in);
        int w=b.getWidth(),h=b.getHeight();
        RGBLuminanceSource src=new RGBLuminanceSource(w,h,b.getRGB(0,0,w,h,null,0,w));
        System.out.println(new QRCodeReader().decode(new BinaryBitmap(new HybridBinarizer(src))).getText());
    }
}

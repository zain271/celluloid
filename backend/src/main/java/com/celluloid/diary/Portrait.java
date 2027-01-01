package com.celluloid.diary;

import java.awt.image.BufferedImage;
import java.io.*;
import java.util.Base64;
import javax.imageio.ImageIO;
import javax.imageio.stream.MemoryCacheImageInputStream;

final class Portrait {
    private static final String PREFIX = "data:image/jpeg;base64,";

    static String data(byte[] bytes) {
        return bytes == null ? null : PREFIX + Base64.getEncoder().encodeToString(bytes);
    }

    static byte[] clean(String value) {
        if (value == null) return null;
        if (!value.startsWith(PREFIX) || value.length()>262144) throw invalid();
        try (var stream = new MemoryCacheImageInputStream(new ByteArrayInputStream(
                Base64.getDecoder().decode(value.substring(PREFIX.length()))))) {
            var reader = ImageIO.getImageReadersByFormatName("JPEG").next();
            try {
                reader.setInput(stream,true,true);
                int size = reader.getWidth(0);
                if (size<64 || size>512 || reader.getHeight(0)!=size) throw invalid();
                var rgb = new BufferedImage(size,size,BufferedImage.TYPE_INT_RGB);
                var graphics = rgb.createGraphics();
                try { graphics.drawImage(reader.read(0),0,0,null); }
                finally { graphics.dispose(); }
                var bytes = new ByteArrayOutputStream();
                ImageIO.write(rgb,"jpg",bytes);
                if (bytes.size()>196608) throw invalid();
                return bytes.toByteArray();
            } finally { reader.dispose(); }
        } catch (IOException | RuntimeException ex) { throw invalid(); }
    }

    private static IllegalArgumentException invalid() {
        return new IllegalArgumentException("Choose a smaller, valid profile photo.");
    }
}

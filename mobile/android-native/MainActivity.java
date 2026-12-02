package br.com.salaopremium.cliente;

import android.os.Bundle;
import android.graphics.Color;
import android.view.View;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import com.getcapacitor.BridgeActivity;

/** O WebView ocupa exclusivamente a área útil; Android 15/16 não sobrepõe o cabeçalho. */
public class MainActivity extends BridgeActivity {
    @Override public void onCreate(Bundle state) {
        WindowCompat.setDecorFitsSystemWindows(getWindow(), false);
        super.onCreate(state);
        final View content = findViewById(android.R.id.content);
        content.setBackgroundColor(Color.WHITE);
        WindowCompat.getInsetsController(getWindow(), content).setAppearanceLightStatusBars(true);
        WindowCompat.getInsetsController(getWindow(), content).setAppearanceLightNavigationBars(true);
        ViewCompat.setOnApplyWindowInsetsListener(content, (view, insets) -> {
            int bars = WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout();
            int keyboard = WindowInsetsCompat.Type.ime();
            Insets safe = insets.getInsets(bars | keyboard);
            view.setPadding(safe.left, safe.top, safe.right, safe.bottom);
            return new WindowInsetsCompat.Builder(insets)
                .setInsets(bars | keyboard, Insets.NONE)
                .setInsetsIgnoringVisibility(bars, Insets.NONE)
                .build();
        });
        ViewCompat.requestApplyInsets(content);
    }
}

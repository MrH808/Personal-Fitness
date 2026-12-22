package io.github.mrh808.liftlog;

import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(RestTimerPlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        // shows behind the status bar on phones where the page can't draw there itself
        getWindow().getDecorView().setBackgroundColor(0xFF0B0B0E);
    }
}

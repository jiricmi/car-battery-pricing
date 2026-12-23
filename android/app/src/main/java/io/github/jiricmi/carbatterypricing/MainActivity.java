package io.github.jiricmi.carbatterypricing;

import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        // Local plugins, registered before the bridge starts.
        registerPlugin(BackupFolderPlugin.class);
        registerPlugin(ReceiptOcrPlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
    }
}

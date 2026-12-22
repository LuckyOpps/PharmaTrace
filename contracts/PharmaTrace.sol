// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/**
 * @title PharmaTrace
 * @notice Tracks pharmaceutical batches across the supply chain with role-based
 *         access control, custody transfers, recalls, and post-dispense
 *         counterfeit scan alerting.
 */
contract PharmaTrace {
    enum Stage {
        Manufactured,
        Distributed,
        AtPharmacy,
        Dispensed,
        Recalled
    }

    struct Batch {
        string batchId;
        string drugName;
        string manufacturerName;
        address manufacturer;
        address currentCustodian;
        uint64 manufacturedAt;
        uint64 expiryDate;
        uint256 quantity;
        Stage stage;
        bool exists;
        uint256 totalScans;
        uint256 postDispenseScanCount;
        bool counterfeitFlagged;
    }

    struct CustodyRecord {
        address from;
        address to;
        Stage stage;
        uint64 timestamp;
        string note;
    }

    struct ScanRecord {
        address scanner;
        uint64 timestamp;
        string location;
        Stage stageAtScan;
        bool flaggedCounterfeit;
    }

    address public regulator;
    mapping(address => bool) public verifiedManufacturers;

    mapping(string => Batch) private batches;
    mapping(string => CustodyRecord[]) private custodyHistory;
    mapping(string => ScanRecord[]) private scanHistory;
    string[] private batchIds;

    event RegulatorTransferred(
        address indexed previousRegulator,
        address indexed newRegulator
    );
    event ManufacturerVerificationUpdated(
        address indexed manufacturer,
        bool verified
    );
    event BatchCreated(
        string indexed batchIdIndexed,
        string batchId,
        string drugName,
        address indexed manufacturer,
        uint256 quantity,
        uint64 expiryDate
    );
    event CustodyTransferred(
        string indexed batchIdIndexed,
        string batchId,
        address indexed from,
        address indexed to,
        Stage newStage,
        uint64 timestamp,
        string note
    );
    event BatchRecalled(
        string indexed batchIdIndexed,
        string batchId,
        address indexed regulator,
        uint64 timestamp,
        string reason
    );
    event ScanLogged(
        string indexed batchIdIndexed,
        string batchId,
        address indexed scanner,
        Stage stageAtScan,
        uint64 timestamp,
        string location,
        bool counterfeitAlert
    );
    event CounterfeitAlert(
        string indexed batchIdIndexed,
        string batchId,
        address indexed scanner,
        uint256 postDispenseScanCount,
        uint64 timestamp,
        string location
    );

    modifier onlyRegulator() {
        require(msg.sender == regulator, "PharmaTrace: caller is not regulator");
        _;
    }

    modifier onlyVerifiedManufacturer() {
        require(
            verifiedManufacturers[msg.sender],
            "PharmaTrace: caller is not a verified manufacturer"
        );
        _;
    }

    constructor() {
        regulator = msg.sender;
        emit RegulatorTransferred(address(0), msg.sender);
    }

    /**
     * @notice Transfers the regulator role to a new address.
     */
    function transferRegulator(address newRegulator) external onlyRegulator {
        require(newRegulator != address(0), "PharmaTrace: zero regulator address");
        address previous = regulator;
        regulator = newRegulator;
        emit RegulatorTransferred(previous, newRegulator);
    }

    /**
     * @notice Grants or revokes verified manufacturer status.
     */
    function setManufacturer(
        address manufacturer,
        bool verified
    ) external onlyRegulator {
        require(manufacturer != address(0), "PharmaTrace: zero manufacturer address");
        verifiedManufacturers[manufacturer] = verified;
        emit ManufacturerVerificationUpdated(manufacturer, verified);
    }

    /**
     * @notice Registers a new pharmaceutical batch in the Manufactured stage.
     */
    function registerBatch(
        string calldata batchId,
        string calldata drugName,
        string calldata manufacturerName,
        uint256 quantity,
        uint64 expiryDate
    ) external onlyVerifiedManufacturer {
        require(bytes(batchId).length > 0, "PharmaTrace: empty batchId");
        require(bytes(drugName).length > 0, "PharmaTrace: empty drugName");
        require(!batches[batchId].exists, "PharmaTrace: batch already exists");
        require(quantity > 0, "PharmaTrace: quantity must be positive");
        require(expiryDate > block.timestamp, "PharmaTrace: expiry must be in future");

        uint64 nowTs = uint64(block.timestamp);

        batches[batchId] = Batch({
            batchId: batchId,
            drugName: drugName,
            manufacturerName: manufacturerName,
            manufacturer: msg.sender,
            currentCustodian: msg.sender,
            manufacturedAt: nowTs,
            expiryDate: expiryDate,
            quantity: quantity,
            stage: Stage.Manufactured,
            exists: true,
            totalScans: 0,
            postDispenseScanCount: 0,
            counterfeitFlagged: false
        });

        batchIds.push(batchId);

        custodyHistory[batchId].push(
            CustodyRecord({
                from: address(0),
                to: msg.sender,
                stage: Stage.Manufactured,
                timestamp: nowTs,
                note: "Batch manufactured and registered"
            })
        );

        emit BatchCreated(
            batchId,
            batchId,
            drugName,
            msg.sender,
            quantity,
            expiryDate
        );
        emit CustodyTransferred(
            batchId,
            batchId,
            address(0),
            msg.sender,
            Stage.Manufactured,
            nowTs,
            "Batch manufactured and registered"
        );
    }

    /**
     * @notice Transfers batch custody to a new custodian and advances its stage.
     *         Recalls must be executed by the regulator via recallBatch.
     */
    function transferCustody(
        string calldata batchId,
        address to,
        Stage nextStage,
        string calldata note
    ) external {
        Batch storage batch = batches[batchId];
        require(batch.exists, "PharmaTrace: batch not found");
        require(
            msg.sender == batch.currentCustodian,
            "PharmaTrace: caller is not current custodian"
        );
        require(to != address(0), "PharmaTrace: zero recipient address");
        require(
            batch.stage != Stage.Recalled,
            "PharmaTrace: batch has been recalled"
        );
        require(
            batch.stage != Stage.Dispensed,
            "PharmaTrace: batch already dispensed"
        );
        require(
            nextStage != Stage.Recalled,
            "PharmaTrace: use recallBatch to recall"
        );
        require(
            uint8(nextStage) > uint8(batch.stage) ||
                (batch.stage == Stage.Distributed &&
                    nextStage == Stage.Distributed),
            "PharmaTrace: invalid stage transition"
        );

        address previousCustodian = batch.currentCustodian;
        uint64 nowTs = uint64(block.timestamp);

        batch.currentCustodian = to;
        batch.stage = nextStage;

        custodyHistory[batchId].push(
            CustodyRecord({
                from: previousCustodian,
                to: to,
                stage: nextStage,
                timestamp: nowTs,
                note: note
            })
        );

        emit CustodyTransferred(
            batchId,
            batchId,
            previousCustodian,
            to,
            nextStage,
            nowTs,
            note
        );
    }

    /**
     * @notice Recalls a batch. Only callable by the regulator.
     */
    function recallBatch(
        string calldata batchId,
        string calldata reason
    ) external onlyRegulator {
        Batch storage batch = batches[batchId];
        require(batch.exists, "PharmaTrace: batch not found");
        require(
            batch.stage != Stage.Recalled,
            "PharmaTrace: batch already recalled"
        );

        uint64 nowTs = uint64(block.timestamp);
        batch.stage = Stage.Recalled;

        custodyHistory[batchId].push(
            CustodyRecord({
                from: batch.currentCustodian,
                to: batch.currentCustodian,
                stage: Stage.Recalled,
                timestamp: nowTs,
                note: reason
            })
        );

        emit BatchRecalled(batchId, batchId, msg.sender, nowTs, reason);
    }

    /**
     * @notice Logs a verification scan for a batch. Flags a counterfeit alert
     *         if the batch is scanned more than once after being Dispensed.
     */
    function logScan(
        string calldata batchId,
        string calldata location
    ) external returns (bool counterfeitAlert) {
        Batch storage batch = batches[batchId];
        require(batch.exists, "PharmaTrace: batch not found");

        uint64 nowTs = uint64(block.timestamp);
        batch.totalScans += 1;

        if (batch.stage == Stage.Dispensed) {
            batch.postDispenseScanCount += 1;
            if (batch.postDispenseScanCount > 1) {
                batch.counterfeitFlagged = true;
                counterfeitAlert = true;
                emit CounterfeitAlert(
                    batchId,
                    batchId,
                    msg.sender,
                    batch.postDispenseScanCount,
                    nowTs,
                    location
                );
            }
        }

        scanHistory[batchId].push(
            ScanRecord({
                scanner: msg.sender,
                timestamp: nowTs,
                location: location,
                stageAtScan: batch.stage,
                flaggedCounterfeit: counterfeitAlert
            })
        );

        emit ScanLogged(
            batchId,
            batchId,
            msg.sender,
            batch.stage,
            nowTs,
            location,
            counterfeitAlert
        );
    }

    function batchExists(string calldata batchId) external view returns (bool) {
        return batches[batchId].exists;
    }

    function getBatch(
        string calldata batchId
    ) external view returns (Batch memory) {
        require(batches[batchId].exists, "PharmaTrace: batch not found");
        return batches[batchId];
    }

    function getCustodyHistory(
        string calldata batchId
    ) external view returns (CustodyRecord[] memory) {
        require(batches[batchId].exists, "PharmaTrace: batch not found");
        return custodyHistory[batchId];
    }

    function getScanHistory(
        string calldata batchId
    ) external view returns (ScanRecord[] memory) {
        require(batches[batchId].exists, "PharmaTrace: batch not found");
        return scanHistory[batchId];
    }

    function getAllBatchIds() external view returns (string[] memory) {
        return batchIds;
    }

    function getBatchCount() external view returns (uint256) {
        return batchIds.length;
    }
}
